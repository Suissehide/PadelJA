import { Injectable } from '@nestjs/common'
import {
  DEFAULT_JA_EXPENSES,
  type incidentInputSchema,
  type JaReport,
  jaExpensesSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { BallsService } from './balls.service'
import { ScheduleService } from './schedule.service'

const day = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'UTC' })

/** Rapport du JA et note de frais (PJA-64) : les données sont déjà dans le tournoi, on les met en forme. */
@Injectable()
export class ReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly balls: BallsService,
  ) {}

  async addIncident(
    tournamentId: string,
    input: z.infer<typeof incidentInputSchema>,
    userId: string,
  ) {
    await this.prisma.incident.create({ data: { tournamentId, ...input, userId } })
  }

  async removeIncident(tournamentId: string, id: string) {
    await this.prisma.incident.deleteMany({ where: { id, tournamentId } })
  }

  async setExpenses(tournamentId: string, expenses: z.infer<typeof jaExpensesSchema>) {
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { jaExpenses: expenses as Prisma.InputJsonValue },
    })
  }

  async report(tournamentId: string): Promise<JaReport> {
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      include: {
        club: true,
        referees: { where: { role: 'JAP' }, include: { user: true } },
        incidents: { orderBy: { createdAt: 'asc' } },
        events: {
          include: {
            registrations: {
              where: { forfeitedAt: { not: null } },
              include: { team: { include: { members: { include: { player: true } } } } },
            },
          },
        },
      },
    })
    const view = await this.schedule.view(tournamentId, true)
    const matches = new Map(view.matches.map((m) => [m.id, m]))
    const teams = new Map<string, string>()
    for (const m of view.matches) {
      if (m.teamAId && m.teamA) teams.set(m.teamAId, m.teamA)
      if (m.teamBId && m.teamB) teams.set(m.teamBId, m.teamB)
    }
    const parsed = jaExpensesSchema.safeParse(t.jaExpenses)
    return {
      tournament: t.name,
      club: t.club.name,
      dates:
        t.startsOn.getTime() === t.endsOn.getTime()
          ? day(t.startsOn)
          : `${day(t.startsOn)} au ${day(t.endsOn)}`,
      homologation: t.homologationNumber,
      referee: t.referees.map((r) => r.user.name || r.user.email).join(', '),
      incidents: t.incidents.map((i) => {
        const m = i.matchId ? matches.get(i.matchId) : undefined
        const context = m
          ? `${m.eventLabel} · ${m.label} · ${m.teamA ?? '?'} / ${m.teamB ?? '?'}`
          : i.teamId
            ? (teams.get(i.teamId) ?? '')
            : ''
        return {
          id: i.id,
          kind: i.kind as 'INCIDENT' | 'DISPUTE',
          text: i.text,
          at: i.createdAt.toISOString(),
          context,
        }
      }),
      forfeits: t.events
        .flatMap((e) =>
          e.registrations.map((r) => ({
            event: eventLabel(e),
            team: r.team.members
              .map((p) => `${p.player.lastName} ${p.player.firstName}`)
              .join(' / '),
            justified: !!r.forfeitJustified,
            reason: r.forfeitReason,
            at: (r.forfeitedAt as Date).toISOString(),
          })),
        )
        .sort((a, b) => a.at.localeCompare(b.at)),
      expenses: parsed.success ? parsed.data : DEFAULT_JA_EXPENSES,
      balls: await this.balls
        .view(tournamentId)
        .then(({ estimate, opened, costCents }) => ({ estimate, opened, costCents })),
    }
  }
}
