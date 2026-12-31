import { Injectable, NotFoundException } from '@nestjs/common'
import { type AgeGroup, ballRule, estimateBallBoxes } from '@padelja/fft-rules'
import type { BallsView } from '@padelja/shared'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'
import { ScheduleService } from './schedule.service'

const DAY = 86_400_000

/** Suivi des balles (PJA-93) : estimation selon le cahier des charges FFT, boîtes ouvertes par match, coût. */
@Injectable()
export class BallsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly live: LiveGateway,
  ) {}

  async view(tournamentId: string): Promise<BallsView> {
    const [t, plan] = await Promise.all([
      this.prisma.tournament.findUniqueOrThrow({
        where: { id: tournamentId },
        include: { events: { orderBy: { createdAt: 'asc' } } },
      }),
      this.schedule.view(tournamentId),
    ])
    const days = Math.round((t.endsOn.getTime() - t.startsOn.getTime()) / DAY) + 1
    // Les pistes sont partagées : la part « par piste » ne compte qu'une fois, sur la première épreuve concernée
    const rule = (e: (typeof t.events)[number]) => ({
      category: e.category,
      ageGroup: e.ageGroup as AgeGroup,
      version: t.rulesVersion,
    })
    const perCourt = t.events.find((e) => ballRule(rule(e)).perCourtPerDay)
    const events = t.events.map((e) => {
      const matches = plan.matches.filter((m) => m.eventId === e.id)
      return {
        eventId: e.id,
        label: matches[0]?.eventLabel ?? e.category,
        estimate: estimateBallBoxes(
          rule(e),
          e.id === perCourt?.id ? plan.courts.length : 0,
          days,
          matches.map((m) => ({ section: m.section ?? null })),
        ),
        opened: matches.reduce((s, m) => s + (m.ballBoxes ?? 0), 0),
      }
    })
    const opened = events.reduce((s, e) => s + e.opened, 0)
    return {
      priceCents: t.ballBoxPriceCents,
      estimate: events.reduce((s, e) => s + e.estimate, 0),
      opened,
      costCents: t.ballBoxPriceCents === null ? null : opened * t.ballBoxPriceCents,
      events,
    }
  }

  /** Boîtes ouvertes sur un match : compte absolu, donc rejouable hors ligne sans doublon. */
  async setBoxes(tournamentId: string, matchId: string, count: number) {
    const { count: n } = await this.prisma.match.updateMany({
      where: { id: matchId, stage: { event: { tournamentId } } },
      data: { ballBoxes: count },
    })
    if (!n) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Match introuvable' })
    this.live.publish(tournamentId, 'schedule.changed', matchId, true)
    return this.view(tournamentId)
  }

  async setPrice(tournamentId: string, priceCents: number | null) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { ballBoxPriceCents: priceCents },
    })
    return this.view(tournamentId)
  }
}
