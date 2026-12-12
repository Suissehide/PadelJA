import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { type AnimationRound, nextRound, standings } from '@padelja/scheduler'
import type { animationScoreSchema } from '@padelja/shared'
import { type Animation, type AnimationInput, generateTournamentCode } from '@padelja/shared'
import type { z } from 'zod'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

type Row = Prisma.AnimationGetPayload<object>
type Unit = { id: string; name: string }
type Round = AnimationRound & { startedAt: string }

const notFound = () =>
  new NotFoundException({ code: 'NOT_FOUND', message: 'Animation introuvable' })

/** Animations du club (PJA-74) : soirées americano, mexicano, mix, montante-descendante. */
@Injectable()
export class AnimationsService {
  constructor(private readonly prisma: PrismaService) {}

  private view(a: Row): Animation {
    const units = a.units as unknown as Unit[]
    const rounds = a.rounds as unknown as Round[]
    const names = new Map(units.map((u) => [u.id, u.name]))
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      date: a.date.toISOString().slice(0, 10),
      format: a.format as Animation['format'],
      teams: a.teams,
      courts: a.courts,
      mixRounds: a.mixRounds,
      roundMinutes: a.roundMinutes,
      finished: a.finished,
      units,
      rounds,
      standings: standings(
        units.map((u) => u.id),
        rounds,
      ).map((s) => ({ ...s, name: names.get(s.id) ?? '' })),
    }
  }

  private async get(clubId: string, id: string) {
    const a = await this.prisma.animation.findFirst({ where: { id, clubId } })
    if (!a) throw notFound()
    return a
  }

  list(clubId: string) {
    return this.prisma.animation
      .findMany({ where: { clubId }, orderBy: { date: 'desc' }, take: 100 })
      .then((rows) => rows.map((a) => ({ ...this.view(a), size: (a.units as unknown[]).length })))
  }

  async create(clubId: string, input: AnimationInput) {
    const units = input.names.map((name, i) => ({ id: `u${i + 1}`, name }))
    for (let attempt = 0; ; attempt++) {
      try {
        const a = await this.prisma.animation.create({
          data: {
            clubId,
            code: generateTournamentCode(),
            name: input.name,
            date: new Date(input.date),
            format: input.format,
            teams: input.teams,
            courts: input.courts,
            mixRounds: input.mixRounds,
            roundMinutes: input.roundMinutes,
            units,
          },
        })
        return this.view(a)
      } catch (e) {
        if (attempt > 3 || (e as { code?: string }).code !== 'P2002') throw e
      }
    }
  }

  read(clubId: string, id: string) {
    return this.get(clubId, id).then((a) => this.view(a))
  }

  /** Round suivant : le précédent doit être complet ; généré en mémoire par le package de planification. */
  async next(clubId: string, id: string) {
    const a = await this.get(clubId, id)
    const rounds = a.rounds as unknown as Round[]
    if (a.finished) throw new ConflictException({ code: 'FINISHED', message: 'Animation terminée' })
    if (rounds.at(-1)?.matches.some((m) => m.scoreA === null || m.scoreB === null))
      throw new ConflictException({
        code: 'ROUND_NOT_FINISHED',
        message: 'Saisis tous les scores du round en cours',
      })
    const round = nextRound(
      {
        format: a.format as Animation['format'],
        units: (a.units as unknown as Unit[]).map((u) => u.id),
        teams: a.teams,
        courts: a.courts,
        mixRounds: a.mixRounds,
      },
      rounds,
    )
    const updated = await this.prisma.animation.update({
      where: { id },
      data: {
        rounds: [
          ...rounds,
          { ...round, startedAt: new Date().toISOString() },
        ] as unknown as Prisma.InputJsonValue,
      },
    })
    return this.view(updated)
  }

  async score(clubId: string, id: string, s: z.infer<typeof animationScoreSchema>) {
    const a = await this.get(clubId, id)
    const rounds = a.rounds as unknown as Round[]
    const match = rounds[s.round]?.matches.find((m) => m.court === s.court)
    if (!match) throw notFound()
    match.scoreA = s.scoreA
    match.scoreB = s.scoreB
    const updated = await this.prisma.animation.update({
      where: { id },
      data: { rounds: rounds as unknown as Prisma.InputJsonValue },
    })
    return this.view(updated)
  }

  async finish(clubId: string, id: string) {
    await this.get(clubId, id)
    return this.view(
      await this.prisma.animation.update({ where: { id }, data: { finished: true } }),
    )
  }

  async publicView(code: string) {
    const a = await this.prisma.animation.findUnique({ where: { code: code.toUpperCase() } })
    if (!a) throw notFound()
    const v = this.view(a)
    return { ...v, id: '' }
  }
}
