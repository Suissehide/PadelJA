import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  canEditEvents,
  type ImportDiff,
  type ImportPair,
  type ImportRequest,
  pairWeight,
  REGISTRATION_STATUS_LABEL,
} from '@padelja/shared'
import type { Gender, Prisma, RegistrationStatus } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { RegistrationsService } from '../registrations/registrations.service'

const TARGET: Record<ImportPair['status'], RegistrationStatus> = {
  MAIN: 'CONFIRMED',
  QUALIFYING: 'QUALIFYING',
  WAITLIST: 'WAITLIST',
  WILDCARD: 'WILDCARD',
}
const label = (players: { lastName: string; firstName: string }[]) =>
  players.map((p) => `${p.lastName} ${p.firstName}`.trim()).join(' / ')

/** Sexe absent du fichier : déduit de l'épreuve (en mixte, joueur 1 homme et joueur 2 femme). */
const sexFor = (gender: Gender, position: number) =>
  gender === 'WOMEN' || (gender === 'MIXED' && position === 2) ? 'F' : 'M'

/**
 * Import MOJA d'une épreuve : le fichier est lu sur l'appareil, l'API compare avec l'existant.
 * Un réimport synchronise : ajouts, retraits, changements de statut ou de classement. Ce que le JAP
 * a décidé à la main (source MANUAL) n'est jamais écrasé : c'est un conflit affiché.
 */
@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registrations: RegistrationsService,
  ) {}

  async preview(tournamentId: string, eventId: string, input: ImportRequest) {
    await this.editable(tournamentId, eventId)
    return (await this.compare(eventId, input.pairs)).diff
  }

  async apply(tournamentId: string, eventId: string, userId: string, input: ImportRequest) {
    const { tournament, event } = await this.editable(tournamentId, eventId)
    const { diff, current } = await this.compare(eventId, input.pairs)
    const keep = (key: string) => !input.accept || input.accept.includes(key)
    const byKey = new Map(input.pairs.map((p, i) => [p.key, { pair: p, index: i }]))

    for (const line of diff.added.filter((l) => keep(l.key))) {
      const { pair, index } = byKey.get(line.key) as { pair: ImportPair; index: number }
      const players = await this.players(tournament.clubId, event.gender, pair)
      await this.prisma.registration.create({
        data: {
          event: { connect: { id: eventId } },
          status: TARGET[pair.status],
          source: 'MOJA',
          weight: pairWeight(players.map((p) => p.ranking)),
          waitlistRank: pair.status === 'WAITLIST' ? 1000 + index : null,
          team: {
            create: {
              members: { create: players.map((p, i) => ({ playerId: p.id, position: i + 1 })) },
            },
          },
        },
      })
    }
    for (const line of diff.changed.filter((l) => keep(l.key))) {
      const { pair, index } = byKey.get(line.key) as { pair: ImportPair; index: number }
      const reg = current.get(line.key)
      if (!reg) continue
      const players = await this.players(tournament.clubId, event.gender, pair)
      await this.prisma.registration.update({
        where: { id: reg.id },
        data: {
          status: TARGET[pair.status],
          weight: pairWeight(players.map((p) => p.ranking)),
          waitlistRank: pair.status === 'WAITLIST' ? 1000 + index : null,
          wildcardNumber: null,
          fetchedAt: new Date(),
        },
      })
    }
    for (const line of diff.removed.filter((l) => keep(l.key))) {
      const reg = current.get(line.key)
      if (reg)
        await this.prisma.registration.update({
          where: { id: reg.id },
          data: { status: 'WITHDRAWN', waitlistRank: null, wildcardNumber: null },
        })
    }
    await this.registrations.renumber(eventId)
    const applied = {
      ...diff,
      added: diff.added.filter((l) => keep(l.key)),
      changed: diff.changed.filter((l) => keep(l.key)),
      removed: diff.removed.filter((l) => keep(l.key)),
    }
    const job = await this.prisma.importJob.create({
      data: {
        tournamentId,
        fileName: input.fileName,
        template: input.template,
        status: 'APPLIED',
        diff: { eventId, ...applied } as Prisma.InputJsonValue,
        decidedAt: new Date(),
      },
    })
    await this.registrations.log(tournamentId, userId, 'import.applied', {
      fileName: input.fileName,
      eventId,
      added: applied.added.length,
      changed: applied.changed.length,
      removed: applied.removed.length,
      conflicts: applied.conflicts.length,
    })
    return { job: this.toJob(job), diff: applied }
  }

  async jobs(tournamentId: string) {
    const rows = await this.prisma.importJob.findMany({
      where: { tournamentId },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map((j) => this.toJob(j))
  }

  // ---------- Comparaison ----------

  private async compare(eventId: string, pairs: ImportPair[]) {
    const regs = await this.prisma.registration.findMany({
      where: { eventId },
      include: {
        team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
      },
      orderBy: { updatedAt: 'desc' },
    })
    type Reg = (typeof regs)[number]
    const current = new Map<string, Reg>()
    for (const r of regs) {
      const key = r.team.members
        .map((m) => m.player.licence)
        .sort()
        .join('-')
      // Une paire inscrite puis désistée puis réinscrite : la plus récente compte
      if (!current.has(key)) current.set(key, r)
    }
    const diff: ImportDiff = { added: [], removed: [], changed: [], conflicts: [], unchanged: 0 }
    const inFile = new Set<string>()

    for (const pair of pairs) {
      // Clé recalculée ici : on ne se fie pas à celle envoyée
      const key = pair.players
        .map((p) => p.licence)
        .sort()
        .join('-')
      pair.key = key
      inFile.add(key)
      const target = TARGET[pair.status]
      const reg = current.get(key)
      const line = { key, label: label(pair.players), status: target }
      if (!reg) {
        diff.added.push(line)
        continue
      }
      if (reg.source !== 'MOJA') {
        if (reg.status !== target)
          diff.conflicts.push({
            ...line,
            status: reg.status,
            reason: `Modifiée à la main (${REGISTRATION_STATUS_LABEL[reg.status]}) ; le fichier dit ${REGISTRATION_STATUS_LABEL[target]}`,
          })
        else diff.unchanged++
        continue
      }
      const changes: string[] = []
      if (reg.status !== target)
        changes.push(
          `${REGISTRATION_STATUS_LABEL[reg.status]} → ${REGISTRATION_STATUS_LABEL[target]}`,
        )
      for (const p of pair.players) {
        const before = reg.team.members.find((m) => m.player.licence === p.licence)?.player
        if (before && before.ranking !== p.ranking)
          changes.push(
            `${p.lastName} : classement ${before.ranking ?? 'NC'} → ${p.ranking ?? 'NC'}`,
          )
      }
      if (changes.length) diff.changed.push({ ...line, changes })
      else diff.unchanged++
    }
    for (const [key, reg] of current)
      if (!inFile.has(key) && reg.source === 'MOJA' && reg.status !== 'WITHDRAWN')
        diff.removed.push({
          key,
          label: label(reg.team.members.map((m) => m.player)),
          status: reg.status,
        })
    return { diff, current }
  }

  private players(clubId: string, gender: Gender, pair: ImportPair) {
    return Promise.all(
      pair.players.map((p, i) =>
        this.registrations.upsertPlayer(clubId, {
          licence: p.licence,
          firstName: p.firstName || '-',
          lastName: p.lastName,
          sex: p.sex ?? sexFor(gender, i + 1),
          birthYear: p.birthYear,
          ranking: p.ranking,
          email: null,
          phone: null,
        }),
      ),
    )
  }

  private async editable(tournamentId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, tournamentId },
      include: { tournament: true },
    })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    if (!canEditEvents(event.tournament.status))
      throw new ConflictException({
        code: 'TOURNAMENT_LOCKED',
        message: 'Tableaux publiés : l’import MOJA est fermé',
      })
    return { tournament: event.tournament, event }
  }

  private toJob(j: {
    id: string
    fileName: string
    template: string | null
    status: string
    createdAt: Date
    diff: unknown
  }) {
    return {
      id: j.id,
      fileName: j.fileName,
      template: j.template,
      status: j.status,
      createdAt: j.createdAt.toISOString(),
      diff: (j.diff as ImportDiff | null) ?? null,
    }
  }
}
