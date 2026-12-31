import { createHmac, timingSafeEqual } from 'node:crypto'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { getMatchFormat, isMatchFormat } from '@padelja/fft-rules'
import {
  type Locale,
  type MatchScore,
  type MyStats,
  type MyTournaments,
  translateLabel,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import { formatOf } from '../draws/match-formats'
import { RankingService } from '../draws/ranking.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { type Pay, shareBalances } from '../registrations/shares'
import { type PlayedMatch, playerStats } from './player-stats'

const DONE = ['FINISHED', 'WALKOVER']
const ACTIVE = ['CONFIRMED', 'WILDCARD', 'QUALIFYING', 'WAITLIST', 'PENDING_VALIDATION']
type Member = { player: { firstName: string; lastName: string } }
const names = (ms: Member[]) =>
  ms.map((m) => `${m.player.firstName} ${m.player.lastName}`).join(' / ')
const ics = (s: string) => s.replace(/[;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')

/**
 * Espace joueur (PJA-65). Les inscriptions sont rattachées au compte par l'e-mail du joueur,
 * vérifié par le lien magique : celles faites avant la création du compte remontent aussi.
 */
@Injectable()
export class PlayerService {
  private readonly env = loadEnv()
  private readonly secret = this.env.BETTER_AUTH_SECRET ?? 'padelja-dev-ics'

  constructor(
    private readonly prisma: PrismaService,
    private readonly ranking: RankingService,
  ) {}

  private sign(userId: string) {
    return createHmac('sha256', `${this.secret}:ics`)
      .update(userId)
      .digest('base64url')
      .slice(0, 22)
  }

  calendarUrl(userId: string) {
    return `${this.env.BETTER_AUTH_URL}/public/calendar/${userId}.${this.sign(userId)}.ics`
  }

  private async data(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Compte supprimé' })
    const email = { equals: user.email, mode: 'insensitive' as const }
    // E-mail du joueur (import MOJA, saisie du JAP) ou contact laissé à l'inscription en ligne
    return this.prisma.team.findMany({
      where: {
        OR: [
          { members: { some: { player: { email } } } },
          { registrations: { some: { contactEmail: email } } },
          // Partenaire inscrit par l'autre joueur : son e-mail est sur sa part (lien de paiement)
          { registrations: { some: { shares: { some: { email } } } } },
        ],
      },
      include: {
        members: { include: { player: true }, orderBy: { position: 'asc' } },
        registrations: {
          include: {
            event: { include: { tournament: { include: { club: true } } } },
            shares: { include: { player: true }, orderBy: { createdAt: 'asc' } },
            payments: true,
          },
        },
        convocations: { orderBy: { createdAt: 'desc' } },
        matchesAsA: {
          include: {
            stage: { select: { eventId: true } },
            court: true,
            teamB: { include: { members: { include: { player: true } } } },
          },
        },
        matchesAsB: {
          include: {
            stage: { select: { eventId: true } },
            court: true,
            teamA: { include: { members: { include: { player: true } } } },
          },
        },
      },
    })
  }

  async tournaments(userId: string): Promise<MyTournaments> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    const email = user.email.toLowerCase()
    const rows = await this.data(userId)
    const today = new Date(new Date().toDateString())
    const list: MyTournaments['tournaments'] = []
    let played = 0
    let won = 0
    for (const team of rows) {
      for (const r of team.registrations) {
        const t = r.event.tournament
        const cancelled =
          !!r.event.cancelledAt ||
          t.status === 'CANCELLED' ||
          (!!t.deletedAt && t.status !== 'DRAFT')
        const shares = this.shares(team.members, r, email)
        const share = shares.find((s) => s.mine)
        const answered = r.shares.find((s) => s.payToken === share?.payToken)?.postponeConfirmedAt
        const matches = [
          ...team.matchesAsA.map((m) => ({ m, side: 'a' as const, other: m.teamB })),
          ...team.matchesAsB.map((m) => ({ m, side: 'b' as const, other: m.teamA })),
        ]
          .filter(({ m }) => m.stage.eventId === r.eventId && m.teamAId && m.teamBId)
          .sort((x, y) => (x.m.scheduledAt?.getTime() ?? 0) - (y.m.scheduledAt?.getTime() ?? 0))
        const mine = []
        for (const { m, side, other } of matches) {
          const done = DONE.includes(m.status)
          if (done && m.status === 'FINISHED') {
            played++
            if (m.winnerId === team.id) won++
          }
          const score = ((m.score as MatchScore | null) ?? [])
            .map((s) => (side === 'a' ? `${s.a}-${s.b}` : `${s.b}-${s.a}`))
            .join(' ')
          mine.push({
            scheduledAt: m.scheduledAt?.toISOString() ?? null,
            court: m.court?.name ?? null,
            opponent: other ? names(other.members) : '',
            score: m.status === 'WALKOVER' ? 'W.O.' : score,
            won: done && m.winnerId ? m.winnerId === team.id : null,
          })
        }
        list.push({
          code: t.code,
          name: t.name,
          club: t.club.name,
          startsOn: t.startsOn.toISOString().slice(0, 10),
          endsOn: t.endsOn.toISOString().slice(0, 10),
          event: eventLabel(r.event),
          pair: names(team.members),
          status: r.status,
          upcoming: t.endsOn >= today && !cancelled,
          cancelled,
          postponeToken:
            r.postponeAskedAt && r.status !== 'WITHDRAWN' && !answered
              ? (share?.payToken ?? null)
              : null,
          convocationId: team.convocations.find((c) => c.tournamentId === t.id)?.id ?? null,
          // Le lien de gestion est celui du contact de l'inscription : pas pour le partenaire
          manageToken: r.contactEmail?.toLowerCase() === email ? r.manageToken : null,
          shares,
          matches: mine,
        })
      }
    }
    list.sort((a, b) => b.startsOn.localeCompare(a.startsOn))
    return {
      calendarUrl: this.calendarUrl(userId),
      stats: {
        tournaments: new Set(list.map((x) => x.code)).size,
        played,
        won,
        categories: [...new Set(list.map((x) => x.event))],
      },
      tournaments: list,
    }
  }

  /** Parts de la paire dans l'ordre des joueurs, avec ce qui reste à payer sur chacune. */
  private shares(
    members: { playerId: string; position: number }[],
    r: {
      contactEmail: string | null
      shares: {
        id: string
        priceCents: number
        playerId: string
        email: string | null
        payToken: string
        player: { firstName: string; lastName: string; email: string | null }
      }[]
      payments: Pay[]
    },
    email: string,
  ) {
    const position = (playerId: string) =>
      members.find((m) => m.playerId === playerId)?.position ?? 9
    const shares = [...r.shares].sort((a, b) => position(a.playerId) - position(b.playerId))
    const balances = shareBalances(shares, r.payments)
    const own = (s: (typeof shares)[number]) => (s.email ?? s.player.email)?.toLowerCase() === email
    // Personne à mon e-mail dans la paire : je suis le contact, ma part est celle du joueur 1
    const anyOwn = shares.some(own)
    return shares.map((s, i) => ({
      player: `${s.player.firstName} ${s.player.lastName}`,
      mine: anyOwn ? own(s) : i === 0 && r.contactEmail?.toLowerCase() === email,
      priceCents: s.priceCents,
      remainingCents: balances[i]?.remainingCents ?? 0,
      payToken: s.payToken,
    }))
  }

  /**
   * Statistiques de jeu (PJA-109), visibles du seul joueur connecté : matchs terminés dans Padel JA,
   * partenaires, face-à-face, palmarès d'après le classement final de chaque épreuve terminée.
   */
  async stats(userId: string): Promise<MyStats> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    const email = user.email.toLowerCase()
    const rows = await this.data(userId)
    const person = (pl: { licence: string; firstName: string; lastName: string }) => ({
      licence: pl.licence,
      name: `${pl.firstName} ${pl.lastName}`,
    })
    const played: PlayedMatch[] = []
    const palmares: MyStats['palmares'] = []
    const rankings = new Map<string, Awaited<ReturnType<RankingService['ranking']>>>()
    for (const team of rows) {
      // Moi : le joueur à mon e-mail, sinon le premier de la paire (contact de l'inscription)
      const me =
        team.members.find((m) => m.player.email?.toLowerCase() === email) ?? team.members[0]
      const partners = team.members.filter((m) => m !== me).map((m) => person(m.player))
      for (const { m, side, other } of [
        ...team.matchesAsA.map((m) => ({ m, side: 'a' as const, other: m.teamB })),
        ...team.matchesAsB.map((m) => ({ m, side: 'b' as const, other: m.teamA })),
      ]) {
        if (m.status !== 'FINISHED' || !other || !m.winnerId) continue
        played.push({
          at: (m.finishedAt ?? m.scheduledAt ?? m.createdAt).getTime(),
          partners,
          opponents: other.members.map((o) => person(o.player)),
          sets: ((m.score as MatchScore | null) ?? []).map((x) =>
            side === 'a' ? { mine: x.a, theirs: x.b } : { mine: x.b, theirs: x.a },
          ),
          won: m.winnerId === team.id,
        })
      }
      for (const r of team.registrations) {
        const t = r.event.tournament
        if (!['CONFIRMED', 'WILDCARD', 'QUALIFYING'].includes(r.status)) continue
        if (!rankings.has(t.id))
          rankings.set(
            t.id,
            await this.ranking.ranking(t.id).catch(() => ({ events: [] }) as never),
          )
        const ev = rankings.get(t.id)?.events.find((e) => e.eventId === r.eventId)
        const finished = ev && !ev.problems.some((p) => p.includes('non terminé'))
        palmares.push({
          code: t.code,
          tournament: t.name,
          event: eventLabel(r.event),
          startsOn: t.startsOn.toISOString().slice(0, 10),
          place: finished ? (ev.rows.find((x) => x.teamId === team.id)?.from ?? null) : null,
          teams: ev?.rows.length ?? 0,
        })
      }
    }
    palmares.sort((a, b) => b.startsOn.localeCompare(a.startsOn))
    return { ...playerStats(played), palmares }
  }

  /** Abonnement calendrier : chaque match programmé, sinon le tournoi en journée entière. */
  async calendar(token: string, locale: Locale = 'fr') {
    const [userId, sig] = token.replace(/\.ics$/, '').split('.')
    const expected = userId ? this.sign(userId) : ''
    if (
      !userId ||
      !sig ||
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    )
      throw new ForbiddenException({ code: 'BAD_TOKEN', message: 'Lien de calendrier invalide' })
    const rows = await this.data(userId)
    const events: string[] = []
    const now = stamp(new Date())
    for (const team of rows) {
      for (const r of team.registrations) {
        if (!ACTIVE.includes(r.status)) continue
        const t = r.event.tournament
        const label = `${t.name} · ${translateLabel(locale, eventLabel(r.event))}`
        const minutes = (format: string) =>
          isMatchFormat(format) ? getMatchFormat(format).durationMin : 60
        const scheduled = [...team.matchesAsA, ...team.matchesAsB].filter(
          (m) => m.scheduledAt && !DONE.includes(m.status) && m.stage.eventId === r.eventId,
        )
        if (scheduled.length)
          for (const m of scheduled) {
            const start = m.scheduledAt as Date
            events.push(
              [
                'BEGIN:VEVENT',
                `UID:match-${m.id}@padelja`,
                `DTSTAMP:${now}`,
                `DTSTART:${stamp(start)}`,
                `DTEND:${stamp(new Date(start.getTime() + minutes(formatOf(m, r.event)) * 60_000))}`,
                `SUMMARY:${ics(`Padel · ${label}`)}`,
                `LOCATION:${ics([t.club.name, translateLabel(locale, m.court?.name ?? '')].filter(Boolean).join(' · '))}`,
                'END:VEVENT',
              ].join('\r\n'),
            )
          }
        else {
          const end = new Date(t.endsOn.getTime() + 86_400_000)
          events.push(
            [
              'BEGIN:VEVENT',
              `UID:reg-${r.id}@padelja`,
              `DTSTAMP:${now}`,
              `DTSTART;VALUE=DATE:${t.startsOn.toISOString().slice(0, 10).replace(/-/g, '')}`,
              `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, '')}`,
              `SUMMARY:${ics(`Padel · ${label}`)}`,
              `LOCATION:${ics(t.club.name)}`,
              'END:VEVENT',
            ].join('\r\n'),
          )
        }
      }
    }
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Padel JA//FR',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Padel JA',
      ...events,
      'END:VCALENDAR',
      '',
    ].join('\r\n')
  }
}
