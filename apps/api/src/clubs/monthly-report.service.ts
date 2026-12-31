import { Injectable, type OnModuleInit } from '@nestjs/common'
import { type MonthlyReport, monthlyReportHtml } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { creditedCents } from '../payments/payable'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'

const IN = ['CONFIRMED', 'WILDCARD', 'QUALIFYING']
const JOB = 'clubs.monthly-report'

/** Bornes d'un mois « AAAA-MM » (UTC) et le mois précédent. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const start = new Date(Date.UTC(y, m - 1, 1))
  const end = new Date(Date.UTC(y, m, 1))
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7)
  return { start, end, prev }
}
/**
 * Bilan mensuel du club (PJA-107) : tournois commencés dans le mois, paires et remplissage, paiements
 * enregistrés dans le mois, audience. Envoyé le 1er à 8 h aux admins, sauf mois vide ou club qui l'a coupé.
 */
@Injectable()
export class MonthlyReportService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle(JOB, async () => void (await this.sendAll()), { cron: '0 8 1 * *' })
  }

  private async figures(clubId: string, month: string) {
    const { start, end } = monthRange(month)
    const [tournaments, payments, days] = await Promise.all([
      this.prisma.tournament.findMany({
        where: {
          clubId,
          status: { notIn: ['DRAFT', 'CANCELLED'] },
          deletedAt: null,
          startsOn: { gte: start, lt: end },
        },
        include: { events: { include: { registrations: { select: { status: true } } } } },
      }),
      this.prisma.payment.findMany({
        where: {
          createdAt: { gte: start, lt: end },
          registration: { event: { tournament: { clubId } } },
        },
        include: { registration: { select: { event: { select: { priceCents: true } } } } },
      }),
      this.prisma.audienceDay.aggregate({
        where: { day: { gte: start, lt: end }, tournament: { clubId } },
        _sum: { visitors: true },
      }),
    ])
    const events = tournaments.flatMap((t) =>
      t.events.map((e) => ({
        label: eventLabel(e),
        teams: e.registrations.filter((r) => IN.includes(r.status)).length,
        capacity: e.maxTeams,
      })),
    )
    let online = 0
    let onSite = 0
    for (const p of payments) {
      const cents = creditedCents(p, p.registration.event.priceCents * 2)
      if (p.method === 'ONLINE') online += cents
      else if (p.method !== 'WAIVED') onSite += cents
    }
    return {
      events,
      figures: {
        tournaments: tournaments.length,
        teams: events.reduce((s, e) => s + e.teams, 0),
        fill: events.length
          ? Math.round(
              (events.reduce((s, e) => s + Math.min(1, e.teams / e.capacity), 0) / events.length) *
                100,
            ) / 100
          : 0,
        onlineCents: online,
        onSiteCents: onSite,
        visitors: days._sum.visitors ?? 0,
      },
    }
  }

  async report(clubId: string, month: string): Promise<MonthlyReport> {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    const { start, end, prev } = monthRange(month)
    const [cur, before, sponsors] = await Promise.all([
      this.figures(clubId, month),
      this.figures(clubId, prev),
      this.prisma.sponsorStat.groupBy({
        by: ['sponsor'],
        where: { clubId, day: { gte: start, lt: end } },
        _sum: { views: true, tvSeconds: true, clicks: true },
        orderBy: { sponsor: 'asc' },
      }),
    ])
    const categories = new Map<string, { label: string; teams: number; capacity: number }>()
    for (const e of cur.events) {
      const c = categories.get(e.label) ?? { label: e.label, teams: 0, capacity: 0 }
      c.teams += e.teams
      c.capacity += e.capacity
      categories.set(e.label, c)
    }
    const f = cur.figures
    return {
      month,
      club: club.name,
      current: f,
      previous: before.figures,
      categories: [...categories.values()],
      sponsors: sponsors.map((s) => ({
        name: s.sponsor,
        views: s._sum.views ?? 0,
        tvSeconds: s._sum.tvSeconds ?? 0,
        clicks: s._sum.clicks ?? 0,
      })),
      empty: !f.tournaments && !f.onlineCents && !f.onSiteCents,
    }
  }

  /** Le 1er du mois : bilan du mois écoulé à chaque club qui le reçoit. */
  async sendAll(now = new Date()) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
      .toISOString()
      .slice(0, 7)
    const clubs = await this.prisma.club.findMany({
      where: { monthlyReport: true },
      include: { memberships: { where: { role: 'ADMIN' }, include: { user: true } } },
    })
    let sent = 0
    for (const club of clubs) {
      // Un club supprimé pendant l'envoi ne bloque pas les suivants
      const r = await this.report(club.id, month).catch(() => null)
      if (!r || r.empty) continue
      const html = monthlyReportHtml(r, `${loadEnv().APP_URL}/espace-club/${club.id}`)
      for (const m of club.memberships)
        if (m.user.email)
          await this.mail
            .send({
              to: m.user.email,
              subject: `Bilan de ${month} · ${club.name}`,
              html,
              text: `Bilan de ${month} : ${r.current.tournaments} tournois, ${r.current.teams} paires. Détail dans l'espace club.`,
            })
            .then(() => sent++)
            .catch(() => undefined)
    }
    return sent
  }
}
