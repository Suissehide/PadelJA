import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { seedLevel, slotLevel } from '@padelja/fft-rules'
import { printName } from '@padelja/shared'
import type { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'
import { type BracketLayout, BracketsService } from './brackets.service'

type Move = { operationId: string; slot: number; with?: number; teamId?: string; confirm?: boolean }
type MoveDetails = {
  eventId: string
  operationId: string
  before: (string | null)[]
  after: (string | null)[]
  summary: string
  undoes?: string
}

/**
 * Placement manuel dans le tableau (PJA-88) : échange de deux places ou pose d'une paire non placée,
 * contrôles (tête de série hors zone, exempt supprimé, match joué ou lancé), journal et annulation.
 * Une opération rejouée (hors ligne) avec le même `operationId` ne s'applique qu'une fois.
 */
@Injectable()
export class DrawMovesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brackets: BracketsService,
    private readonly live: LiveGateway,
  ) {}

  private async stage(tournamentId: string, eventId: string) {
    const stage = await this.prisma.stage.findFirst({
      where: { eventId, type: 'BRACKET', event: { tournamentId } },
    })
    if (!stage)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Pas encore de tableau pour cette épreuve',
      })
    return { stage, layout: stage.layout as unknown as BracketLayout }
  }

  private async labels(teamIds: string[]) {
    const teams = await this.prisma.team.findMany({
      where: { id: { in: teamIds } },
      include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
    })
    return new Map(
      teams.map((t) => [t.id, t.members.map((m) => printName(m.player, false)).join(' / ')]),
    )
  }

  /** Paires retenues pour l'épreuve mais absentes du tableau. */
  private async unplaced(eventId: string, placement: (string | null)[]) {
    const placed = new Set(placement.filter(Boolean))
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { in: ['CONFIRMED', 'WILDCARD'] } },
      orderBy: { seed: 'asc' },
    })
    const ids = regs.map((r) => r.teamId).filter((id) => !placed.has(id))
    const label = await this.labels(ids)
    return ids.map((teamId) => ({ teamId, label: label.get(teamId) ?? '' }))
  }

  async result(tournamentId: string, eventId: string, warnings: string[] = []) {
    const { layout } = await this.stage(tournamentId, eventId)
    const label = await this.labels(layout.placement.filter((t): t is string => !!t))
    return {
      draw: await this.brackets.view(tournamentId, eventId),
      slots: layout.placement.map((teamId, slot) => ({
        slot,
        teamId,
        label: teamId ? (label.get(teamId) ?? '') : null,
      })),
      unplaced: await this.unplaced(eventId, layout.placement),
      warnings,
    }
  }

  private done(tournamentId: string, operationId: string) {
    return this.prisma.tournamentLog.findFirst({
      where: {
        tournamentId,
        action: { in: ['draw.moved', 'draw.move.undone'] },
        details: { path: ['operationId'], equals: operationId },
      },
    })
  }

  async move(tournamentId: string, eventId: string, userId: string, input: Move) {
    if (await this.done(tournamentId, input.operationId)) return this.result(tournamentId, eventId)
    const { stage, layout } = await this.stage(tournamentId, eventId)
    const { size } = layout
    const before = [...layout.placement]
    const after = [...layout.placement]
    const inRange = (s: number) => s >= 0 && s < size
    if (
      !inRange(input.slot) ||
      (input.with !== undefined && (!inRange(input.with) || input.with === input.slot))
    )
      throw new BadRequestException({ code: 'BAD_SLOT', message: 'Place hors du tableau' })
    const moved: { team: string; slot: number }[] = []
    if (input.with !== undefined) {
      const [a, b] = [after[input.slot] ?? null, after[input.with] ?? null]
      after[input.slot] = b
      after[input.with] = a
      if (a) moved.push({ team: a, slot: input.with })
      if (b) moved.push({ team: b, slot: input.slot })
    } else {
      const teamId = input.teamId as string
      const free = await this.unplaced(eventId, before)
      if (!free.some((u) => u.teamId === teamId))
        throw new BadRequestException({
          code: 'NOT_UNPLACED',
          message: 'Cette paire n’est pas en attente de placement',
        })
      after[input.slot] = teamId
      moved.push({ team: teamId, slot: input.slot })
    }

    // Contrôles : têtes de série hors de leur zone, exempt supprimé (avertissements)
    const regs = await this.prisma.registration.findMany({
      where: { eventId, teamId: { in: moved.map((m) => m.team) } },
      select: { teamId: true, seed: true },
    })
    const rank = new Map(regs.map((r) => [r.teamId, (r.seed ?? 1e9) - 1]))
    const label = await this.labels([
      ...new Set([...before, ...after].filter((t): t is string => !!t)),
    ])
    const warnings: string[] = []
    for (const m of moved) {
      const r = rank.get(m.team) ?? 1e9
      // ponytail: tête de série = rang < taille / 4 (4 TS pour 16 places) ; seedCount FFT exact si besoin
      if (r < size / 4 && seedLevel(size, r) !== slotLevel(size, m.slot))
        warnings.push(`Tête de série n°${r + 1} (${label.get(m.team)}) placée hors de sa zone`)
    }
    if (before[input.slot] === null && input.teamId)
      warnings.push(`Exempt supprimé : la place ${input.slot + 1} recevait un exempt`)

    const summary =
      input.with !== undefined
        ? `Échange des places ${input.slot + 1} et ${input.with + 1} : ${label.get(before[input.slot] ?? '') ?? 'exempt'} ↔ ${label.get(before[input.with] ?? '') ?? 'exempt'}`
        : `${label.get(input.teamId ?? '')} placée en ${input.slot + 1}${before[input.slot] ? ` à la place de ${label.get(before[input.slot] ?? '')}` : ''}`
    await this.apply(
      tournamentId,
      userId,
      stage.id,
      layout,
      {
        eventId,
        operationId: input.operationId,
        before,
        after,
        summary,
      },
      input.confirm,
    )
    return this.result(tournamentId, eventId, warnings)
  }

  /** Annule le dernier déplacement de l'épreuve s'il est toujours en place. */
  async undo(tournamentId: string, eventId: string, userId: string, operationId: string) {
    if (await this.done(tournamentId, operationId)) return this.result(tournamentId, eventId)
    const { stage, layout } = await this.stage(tournamentId, eventId)
    const logs = await this.prisma.tournamentLog.findMany({
      where: {
        tournamentId,
        action: { in: ['draw.moved', 'draw.move.undone'] },
        details: { path: ['eventId'], equals: eventId },
      },
      orderBy: { createdAt: 'desc' },
    })
    const undone = new Set(logs.map((l) => (l.details as MoveDetails).undoes).filter(Boolean))
    const last = logs.find((l) => l.action === 'draw.moved' && !undone.has(l.id))
    if (!last)
      throw new ConflictException({
        code: 'NOTHING_TO_UNDO',
        message: 'Aucun déplacement à annuler',
      })
    const d = last.details as MoveDetails
    if (JSON.stringify(d.after) !== JSON.stringify(layout.placement))
      throw new ConflictException({
        code: 'DRAW_CHANGED',
        message: 'Le tableau a changé depuis : annulation impossible',
      })
    await this.apply(
      tournamentId,
      userId,
      stage.id,
      layout,
      {
        eventId,
        operationId,
        before: d.after,
        after: d.before,
        summary: `Annulation : ${d.summary}`,
        undoes: last.id,
      },
      true,
    )
    return this.result(tournamentId, eventId)
  }

  private async apply(
    tournamentId: string,
    userId: string,
    stageId: string,
    layout: BracketLayout,
    details: MoveDetails,
    confirm = false,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const started = await tx.match.findMany({
        where: { stageId, status: { in: ['CALLED', 'IN_PROGRESS'] } },
        select: { id: true, teamAId: true, teamBId: true },
      })
      await tx.stage.update({
        where: { id: stageId },
        data: {
          layout: { ...layout, placement: details.after } as unknown as Prisma.InputJsonValue,
        },
      })
      await this.brackets.propagate(tx, stageId)
      const changed = started.length
        ? (await tx.match.findMany({ where: { id: { in: started.map((m) => m.id) } } })).filter(
            (m) => {
              const was = started.find((s) => s.id === m.id)
              return was && (was.teamAId !== m.teamAId || was.teamBId !== m.teamBId)
            },
          )
        : []
      if (changed.length && !confirm)
        throw new ConflictException({
          code: 'MATCH_STARTED',
          message: 'Un match appelé ou en cours change de paires : confirme le déplacement',
        })
      for (const m of changed)
        await tx.match.update({
          where: { id: m.id },
          data: {
            status: m.teamAId && m.teamBId ? 'READY' : 'PENDING',
            startedAt: null,
            version: { increment: 1 },
          },
        })
      await tx.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: details.undoes ? 'draw.move.undone' : 'draw.moved',
          details: details as unknown as Prisma.InputJsonValue,
        },
      })
    })
    this.live.publish(tournamentId, 'draw.changed')
  }

  async history(tournamentId: string, eventId: string) {
    const logs = await this.prisma.tournamentLog.findMany({
      where: {
        tournamentId,
        action: { in: ['draw.moved', 'draw.move.undone'] },
        details: { path: ['eventId'], equals: eventId },
      },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return logs.map((l) => ({
      id: l.id,
      kind: l.action === 'draw.moved' ? ('move' as const) : ('undo' as const),
      summary: (l.details as MoveDetails).summary,
      userName: l.user?.name ?? null,
      createdAt: l.createdAt.toISOString(),
    }))
  }
}
