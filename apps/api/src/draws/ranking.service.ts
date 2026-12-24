import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { finalRanking, type Gender } from '@padelja/fft-rules'
import { rankingCsv } from '@padelja/moja'
import { PrismaService } from '../prisma/prisma.service'
import { type BracketLayout, BracketsService } from './brackets.service'
import { loadPoolTables } from './pool-tables'
import { PoolsService } from './pools.service'

const GENDER = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const
const MOJA_STATUS: Record<string, string> = {
  CONFIRMED: 'MAIN',
  WILDCARD: 'WILDCARD',
  QUALIFYING: 'QUALIFYING',
}
const OPEN = new Set(['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'])

/** Classement final par épreuve (points FFT) et fichier d'export MOJA. */
@Injectable()
export class RankingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brackets: BracketsService,
    private readonly pools: PoolsService,
  ) {}

  async ranking(tournamentId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        events: {
          orderBy: { createdAt: 'asc' },
          include: {
            stages: { include: { matches: true } },
            registrations: {
              where: { status: { in: ['CONFIRMED', 'WILDCARD', 'QUALIFYING'] } },
              include: {
                team: {
                  include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
                },
              },
            },
          },
        },
      },
    })
    if (!tournament)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const exported = await this.prisma.tournamentLog.findFirst({
      where: { tournamentId, action: 'ranking.exported' },
      orderBy: { createdAt: 'desc' },
    })
    const events = []
    for (const event of tournament.events) {
      const problems: string[] = []
      const bracketStage = event.stages.find((s) => s.type === 'BRACKET')
      const poolStage = event.stages.find((s) => s.type === 'POOL')
      if (event.registrations.length && !bracketStage && !poolStage)
        problems.push('Aucun tableau ni poule')
      const matches = event.stages.flatMap((s) => s.matches)
      const open = matches.filter((m) => OPEN.has(m.status)).length
      if (open)
        problems.push(`${open} match${open > 1 ? 's' : ''} non terminé${open > 1 ? 's' : ''}`)
      const noScore = matches.filter((m) => m.status === 'FINISHED' && !m.score).length
      if (noScore)
        problems.push(`${noScore} score${noScore > 1 ? 's' : ''} manquant${noScore > 1 ? 's' : ''}`)

      const bracket = bracketStage ? (await this.brackets.view(tournamentId, event.id)).places : []
      const pools = poolStage
        ? (await this.pools.view(tournamentId, event.id)).pools.map((p) =>
            p.standings.map((s) => s.teamId),
          )
        : []
      const layout = bracketStage?.layout as BracketLayout | undefined
      const pairs = event.registrations.length
      const noPoints = (await loadPoolTables(this.prisma, event.id))?.out
      const ranking = pairs
        ? finalRanking({
            bracket: bracket.map((p) => ({ team: p.teamId, place: p.place })),
            elimination: layout ? layout.format !== 'TMC' : false,
            pools,
            pairs,
            category: event.category,
            gender: event.gender as Gender,
            bracketPairs: layout?.placement.filter(Boolean).length,
            noPoints,
          })
        : []
      const byTeam = new Map(event.registrations.map((r) => [r.teamId, r]))
      const unranked = event.registrations.filter((r) => !ranking.some((p) => p.team === r.teamId))
      if (unranked.length)
        problems.push(
          `Paire${unranked.length > 1 ? 's' : ''} non classée${unranked.length > 1 ? 's' : ''} : ${unranked
            .map((r) => r.team.members.map((m) => m.player.lastName).join(' / '))
            .join(', ')}`,
        )
      events.push({
        eventId: event.id,
        label: `${event.category} ${GENDER[event.gender]}`,
        pairs,
        problems,
        rows: ranking.flatMap((p) => {
          const reg = byTeam.get(p.team)
          if (!reg) return []
          return [
            {
              teamId: p.team,
              from: p.from,
              to: p.to,
              points: p.points,
              status: MOJA_STATUS[reg.status] ?? reg.status,
              players: reg.team.members.map(({ player }) => ({
                licence: player.licence,
                lastName: player.lastName,
                firstName: player.firstName,
                birthYear: player.birthYear,
                hideName: player.hideName,
              })),
            },
          ]
        }),
      })
    }
    return { events, exportedAt: exported?.createdAt.toISOString() ?? null }
  }

  /** Fichier MOJA : refusé tant qu'un contrôle bloque ; passe le tournoi à « exporté », réexport journalisé. */
  async export(tournamentId: string, userId: string) {
    const tournament = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
    })
    if (tournament.status !== 'FINISHED' && tournament.status !== 'EXPORTED')
      throw new ConflictException({
        code: 'NOT_FINISHED',
        message: 'Passe d’abord le tournoi à « Terminé »',
      })
    const { events } = await this.ranking(tournamentId)
    const problems = events.flatMap((e) => e.problems.map((p) => `${e.label} : ${p}`))
    if (problems.length)
      throw new ConflictException({ code: 'RANKING_INCOMPLETE', message: problems.join(' · ') })
    // Paire absente sans justification en poule : elle ne figure pas sur l'état de résultats (guide 2027, p. 55)
    const content = rankingCsv(
      (
        await Promise.all(
          events.map(async (e) => {
            const out = (await loadPoolTables(this.prisma, e.eventId))?.out
            return e.rows.filter((r) => !out?.has(r.teamId)).map((r) => ({ ...r, event: e.label }))
          }),
        )
      ).flat(),
    )
    await this.prisma.$transaction([
      this.prisma.tournament.update({ where: { id: tournamentId }, data: { status: 'EXPORTED' } }),
      this.prisma.tournamentLog.create({
        data: {
          tournamentId,
          userId,
          action: 'ranking.exported',
          details: {
            reexport: tournament.status === 'EXPORTED',
            pairs: events.reduce((n, e) => n + e.rows.length, 0),
          },
        },
      }),
    ])
    return {
      fileName: `classement-${tournament.code}-${new Date().toISOString().slice(0, 10)}.csv`,
      content,
    }
  }
}
