import { Injectable, NotFoundException } from '@nestjs/common'
import {
  type Locale,
  mapItemSchema,
  type PublicLive,
  type ShareKind,
  shareLines,
  shareText,
  tvConfigSchema,
} from '@padelja/shared'
import { brandOf } from '../clubs/clubs.service'
import { isOnline } from '../common/online'
import { loadEnv } from '../config/env'
import { BracketsService } from '../draws/brackets.service'
import { listPng } from '../draws/podium'
import { PoolsService } from '../draws/pools.service'
import { ScheduleService } from '../draws/schedule.service'
import { LiveGateway } from '../live/live.gateway'
import { activeBanners } from '../messages/banners'
import { PrismaService } from '../prisma/prisma.service'
import { TournamentsService } from '../tournaments/tournaments.service'
import { type OgTournament, ogCardPng } from './og'

/** Vue publique gardée 2 s : 200 spectateurs qui rechargent au même événement ne font qu'un calcul. */
const TTL = 2000
const GENDER = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const

/** Durée du clignotement d'une paire rappelée sur l'écran TV. */
const RECALL_BLINK_MS = 10 * 60_000
@Injectable()
export class PublicService {
  private readonly cache = new Map<string, { at: number; view: Promise<PublicLive>; seq: number }>()

  constructor(
    private readonly prisma: PrismaService,
    private readonly tournaments: TournamentsService,
    private readonly schedule: ScheduleService,
    private readonly brackets: BracketsService,
    private readonly pools: PoolsService,
    private readonly live: LiveGateway,
  ) {}

  /** Vue gardée 2 s, recalculée dès qu'un événement du tournoi est passé depuis. */
  /** Données de l'aperçu de lien (Open Graph) ; null pour un code inconnu, un brouillon ou un tournoi supprimé. */
  async og(code: string): Promise<OgTournament | null> {
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        startsOn: true,
        endsOn: true,
        deletedAt: true,
        club: { select: { name: true, color: true } },
        events: { select: { category: true, gender: true }, orderBy: { createdAt: 'asc' } },
      },
    })
    if (!isOnline(t)) return null
    const inTournament = { stage: { event: { tournamentId: t.id } } }
    const [played, total] =
      t.status === 'IN_PROGRESS'
        ? await Promise.all([
            this.prisma.match.count({
              where: { ...inTournament, status: { in: ['FINISHED', 'WALKOVER', 'NOT_PLAYED'] } },
            }),
            this.prisma.match.count({ where: inTournament }),
          ])
        : [0, 0]
    return {
      code: t.code,
      name: t.name,
      club: t.club.name,
      color: t.club.color,
      status: t.status,
      startsOn: t.startsOn.toISOString().slice(0, 10),
      endsOn: t.endsOn.toISOString().slice(0, 10),
      events: t.events.map((e) => `${e.category} ${GENDER[e.gender]}`),
      played,
      total,
    }
  }

  async ogPng(code: string) {
    const t = await this.og(code)
    if (!t)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    return ogCardPng(t)
  }

  async view(code: string) {
    const t = await this.prisma.tournament.findUnique({ where: { code }, select: { id: true } })
    const seq = t ? this.live.current(t.id) : -1
    const hit = this.cache.get(code)
    if (hit && hit.seq === seq && Date.now() - hit.at < TTL) return hit.view
    const view = this.build(code)
    this.cache.set(code, { at: Date.now(), view, seq })
    view.catch(() => this.cache.delete(code))
    return view
  }

  private async build(code: string): Promise<PublicLive> {
    const pub = await this.tournaments.getPublic(code)
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { code },
      select: {
        id: true,
        club: true,
        events: {
          select: { id: true, category: true, gender: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    })
    const plan = await this.schedule.view(t.id, true)
    const courts = new Map(plan.courts.map((c) => [c.id, c.name]))
    // Rappels de moins de 10 min sur les matchs en cours : la paire rappelée clignote sur la TV
    const recalls = await this.prisma.match.findMany({
      where: {
        stage: { event: { tournamentId: t.id } },
        status: 'IN_PROGRESS',
        recalledAt: { gte: new Date(Date.now() - RECALL_BLINK_MS) },
      },
      select: { id: true, teamAId: true, teamBId: true, recalledTeamIds: true },
    })
    const recalled = new Map(
      recalls.map((r) => {
        const a = !!r.teamAId && r.recalledTeamIds.includes(r.teamAId)
        const b = !!r.teamBId && r.recalledTeamIds.includes(r.teamBId)
        return [r.id, a && b ? 'AB' : a ? 'A' : b ? 'B' : null] as const
      }),
    )
    const none = () => null
    return {
      tournament: { ...pub, id: t.id },
      brand: brandOf(t.club),
      tv: t.club.pro
        ? {
            color: t.club.color,
            logoUrl: t.club.logoUrl,
            centralCourt: plan.courts.find((c) => c.central)?.name ?? plan.courts[0]?.name ?? null,
            config: tvConfigSchema.safeParse(t.club.tvConfig).data ?? {
              channels: [],
              sponsors: [],
            },
          }
        : null,
      courts: plan.courts.map((c) => c.name),
      courtMap: (
        await this.prisma.court.findMany({
          where: { clubId: t.club.id },
          orderBy: { position: 'asc' },
        })
      ).flatMap((c, i) =>
        c.mapX === null || c.mapY === null
          ? []
          : [
              {
                number: i + 1,
                name: c.name,
                x: c.mapX,
                y: c.mapY,
                vertical: c.mapVertical,
                active: c.active,
              },
            ],
      ),
      messages: await activeBanners(this.prisma, t.id),
      mapItems: mapItemSchema.array().safeParse(t.club.mapItems).data ?? [],
      matches: plan.matches
        .filter((m) => m.status !== 'NOT_PLAYED')
        .sort((a, b) => (a.scheduledAt ?? 'z').localeCompare(b.scheduledAt ?? 'z'))
        .map((m) => ({
          id: m.id,
          eventLabel: m.eventLabel,
          label: m.label,
          teamA: m.teamA,
          teamB: m.teamB,
          status: m.status,
          court: m.courtId ? (courts.get(m.courtId) ?? null) : null,
          scheduledAt: m.scheduledAt,
          startedAt: m.startedAt,
          recalled: recalled.get(m.id) ?? null,
        })),
      events: await Promise.all(
        t.events.map(async (e) => ({
          id: e.id,
          label: `${e.category} ${GENDER[e.gender]}`,
          draw: await this.brackets.view(t.id, e.id, true).catch(none),
          pools: await this.pools.view(t.id, e.id, true).catch(none),
        })),
      ),
    }
  }

  /** Partage en un geste (PJA-91) : texte WhatsApp, lien public et image, noms de la vue publique (PJA-52). */
  async share(
    code: string,
    kind: ShareKind,
    eventId?: string,
    matchId?: string,
    locale: Locale = 'fr',
  ) {
    const live = await this.view(code)
    const { title, lines } = shareLines(live, kind, eventId, matchId, locale)
    const env = loadEnv()
    const url = `${env.APP_URL}/t/${live.tournament.code}`
    const q = new URLSearchParams({
      kind,
      ...(eventId ? { event: eventId } : {}),
      ...(matchId ? { match: matchId } : {}),
      ...(locale === 'fr' ? {} : { lang: locale }),
    })
    return {
      title,
      lines,
      text: shareText(title, lines, url),
      url,
      imagePath: `/public/tournaments/${live.tournament.code}/share.png?${q}`,
    }
  }

  async sharePng(
    code: string,
    kind: ShareKind,
    eventId?: string,
    matchId?: string,
    locale: Locale = 'fr',
  ) {
    const { title, lines } = await this.share(code, kind, eventId, matchId, locale)
    const club = await this.prisma.tournament.findUniqueOrThrow({
      where: { code: code.toUpperCase() },
      select: { club: { select: { name: true, color: true } } },
    })
    const [name, ...rest] = title.split(' · ')
    return listPng({
      title: name ?? title,
      subtitle: rest.join(' · '),
      club: club.club.name,
      color: club.club.color,
      lines,
      locale,
    })
  }
}
