import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import type { circuitInputSchema } from '@padelja/shared'
import { generateTournamentCode, printName } from '@padelja/shared'
import type { z } from 'zod'
import { isOnline } from '../common/online'
import { RankingService } from '../draws/ranking.service'
import type { Circuit } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { circuitStandings, type StageResult } from './standings'

const DONE = ['FINISHED', 'EXPORTED', 'ARCHIVED']
const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Circuit introuvable' })

/** Circuits multi-clubs (PJA-98) : étapes prises parmi les tournois de tous les clubs, classement cumulé. */
@Injectable()
export class CircuitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ranking: RankingService,
  ) {}

  async list(clubId: string) {
    const list = await this.prisma.circuit.findMany({
      where: { clubId },
      orderBy: { createdAt: 'desc' },
    })
    const done = await this.prisma.tournament.findMany({
      where: {
        id: { in: list.flatMap((c) => c.stageIds) },
        deletedAt: null,
        status: { in: DONE as ('FINISHED' | 'EXPORTED' | 'ARCHIVED')[] },
      },
      select: { id: true },
    })
    const finished = new Set(done.map((t) => t.id))
    return list.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      stages: c.stageIds.length,
      played: c.stageIds.filter((id) => finished.has(id)).length,
      qualifiers: c.qualifiers,
    }))
  }

  async create(clubId: string, input: z.infer<typeof circuitInputSchema>) {
    for (let attempt = 0; ; attempt++) {
      try {
        const c = await this.prisma.circuit.create({
          data: { clubId, code: generateTournamentCode(), ...input, stageIds: [] },
        })
        return this.view(c)
      } catch (e) {
        if (attempt > 3 || (e as { code?: string }).code !== 'P2002') throw e
      }
    }
  }

  async read(clubId: string, id: string) {
    return this.view(await this.get(clubId, id))
  }

  async update(clubId: string, id: string, input: z.infer<typeof circuitInputSchema>) {
    await this.get(clubId, id)
    return this.view(await this.prisma.circuit.update({ where: { id }, data: input }))
  }

  /** Ajoute une étape par le code public du tournoi, quel que soit son club. */
  async addStage(clubId: string, id: string, code: string) {
    const c = await this.get(clubId, id)
    const t = await this.prisma.tournament.findUnique({ where: { code: code.toUpperCase() } })
    if (!isOnline(t))
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Aucun tournoi publié avec ce code',
      })
    if (c.stageIds.includes(t.id))
      throw new ConflictException({
        code: 'ALREADY_STAGE',
        message: 'Ce tournoi est déjà une étape',
      })
    return this.view(
      await this.prisma.circuit.update({
        where: { id },
        data: { stageIds: [...c.stageIds, t.id] },
      }),
    )
  }

  async removeStage(clubId: string, id: string, tournamentId: string) {
    const c = await this.get(clubId, id)
    return this.view(
      await this.prisma.circuit.update({
        where: { id },
        data: { stageIds: c.stageIds.filter((s) => s !== tournamentId) },
      }),
    )
  }

  async publicRead(code: string) {
    const c = await this.prisma.circuit.findUnique({ where: { code } })
    if (!c) throw notFound()
    return this.view(c)
  }

  private async get(clubId: string, id: string) {
    const c = await this.prisma.circuit.findFirst({ where: { id, clubId } })
    if (!c) throw notFound()
    return c
  }

  private async view(c: Circuit) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: c.clubId } })
    const found = await this.prisma.tournament.findMany({
      where: { id: { in: c.stageIds }, deletedAt: null },
      include: { club: true },
    })
    const tournaments = c.stageIds.flatMap((id) => found.filter((t) => t.id === id))
    const results: StageResult[][] = []
    for (const t of tournaments.filter((x) => DONE.includes(x.status))) {
      const r = await this.ranking.ranking(t.id)
      results.push(
        r.events.flatMap((e) =>
          e.rows.flatMap((row) =>
            row.players.map((p) => ({
              group: e.label.split(' ').slice(1).join(' '),
              player: p.licence,
              name: printName({ ...p, ranking: null } as Parameters<typeof printName>[0]),
              place: row.from,
            })),
          ),
        ),
      )
    }
    return {
      id: c.id,
      code: c.code,
      name: c.name,
      clubName: club.name,
      scale: c.scale,
      participation: c.participation,
      qualifiers: c.qualifiers,
      stages: tournaments.map((t) => ({
        tournamentId: t.id,
        code: t.code,
        name: t.name,
        clubName: t.club.name,
        city: t.club.city,
        startsOn: t.startsOn.toISOString().slice(0, 10),
        done: DONE.includes(t.status),
      })),
      standings: circuitStandings(results, c.scale, c.participation, c.qualifiers).map((g) => ({
        label: g.label,
        rows: g.rows.map(({ rank, name, points, stages, qualified }) => ({
          rank,
          name,
          points,
          stages,
          qualified,
        })),
      })),
    }
  }
}
