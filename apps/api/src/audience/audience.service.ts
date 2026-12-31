import { createHash, randomBytes } from 'node:crypto'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { tvConfigSchema } from '@padelja/shared'
import { isOnline } from '../common/online'
import { PrismaService } from '../prisma/prisma.service'

const today = () => new Date(new Date().toISOString().slice(0, 10))

/**
 * Audience des sponsors (PJA-106), sans cookie ni donnée personnelle : la page en direct et l'écran TV
 * envoient un signal, le serveur incrémente des compteurs par jour. Un visiteur unique est reconnu par
 * l'empreinte de son adresse IP et de son navigateur avec un sel tiré au hasard chaque jour, gardée
 * en mémoire le temps de la journée : rien n'est écrit, et l'empreinte de la veille ne peut plus être recalculée.
 * ponytail: mémoire d'un seul serveur ; avec plusieurs instances, mettre l'ensemble dans Redis.
 */
@Injectable()
export class AudienceService {
  private day = ''
  private salt = randomBytes(16)
  private seen = new Set<string>()

  constructor(private readonly prisma: PrismaService) {}

  private async tournament(code: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true },
    })
    if (!isOnline(t))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const sponsors = t.club.pro
      ? (tvConfigSchema.safeParse(t.club.tvConfig).data?.sponsors ?? [])
      : []
    return { t, sponsors }
  }

  private bump(
    clubId: string,
    tournamentId: string,
    sponsor: string,
    data: { views?: number; tvSeconds?: number; clicks?: number },
  ) {
    const day = today()
    return this.prisma.sponsorStat.upsert({
      where: { clubId_tournamentId_sponsor_day: { clubId, tournamentId, sponsor, day } },
      create: { clubId, tournamentId, sponsor, day, ...data },
      update: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { increment: v }])),
    })
  }

  /** Visite de la page en direct (visiteur unique du jour, affichage de chaque sponsor) ou sponsor vu à la TV. */
  async beacon(
    code: string,
    input: { kind: 'page' } | { kind: 'tv'; sponsor: string; seconds: number },
    visitor: { ip: string; agent: string },
  ) {
    const { t, sponsors } = await this.tournament(code)
    if (input.kind === 'tv') {
      if (!sponsors.some((s) => s.name === input.sponsor)) return
      await this.bump(t.clubId, t.id, input.sponsor, { tvSeconds: input.seconds })
      return
    }
    const day = today().toISOString().slice(0, 10)
    if (day !== this.day) {
      this.day = day
      this.salt = randomBytes(16)
      this.seen.clear()
    }
    const key = createHash('sha256')
      .update(this.salt)
      .update(`${t.id}|${visitor.ip}|${visitor.agent}`)
      .digest('base64')
    if (this.seen.has(key)) return
    this.seen.add(key)
    await this.prisma.audienceDay.upsert({
      where: { tournamentId_day: { tournamentId: t.id, day: today() } },
      create: { tournamentId: t.id, day: today(), visitors: 1 },
      update: { visitors: { increment: 1 } },
    })
    for (const s of sponsors) await this.bump(t.clubId, t.id, s.name, { views: 1 })
  }

  /** Clic vers le site du sponsor : compté, puis redirection vers l'adresse saisie par le club (jamais une adresse reçue). */
  async click(code: string, index: number) {
    const { t, sponsors } = await this.tournament(code)
    const sponsor = sponsors[index]
    if (!sponsor?.url)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Sponsor introuvable' })
    await this.bump(t.clubId, t.id, sponsor.name, { clicks: 1 })
    return sponsor.url
  }

  /** Tableau du club pour une période (dates incluses). */
  async stats(clubId: string, from: string, to: string) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (!club.pro)
      throw new ForbiddenException({ code: 'CLUB_PRO_REQUIRED', message: 'Réservé au Club Pro' })
    const range = { gte: new Date(from), lte: new Date(to) }
    const [rows, days] = await Promise.all([
      this.prisma.sponsorStat.groupBy({
        by: ['sponsor'],
        where: { clubId, day: range },
        _sum: { views: true, tvSeconds: true, clicks: true },
        orderBy: { sponsor: 'asc' },
      }),
      this.prisma.audienceDay.findMany({
        where: { day: range, tournament: { clubId } },
        include: { tournament: { select: { name: true, code: true } } },
      }),
    ])
    const visitors = new Map<string, { name: string; code: string; visitors: number }>()
    for (const d of days) {
      const v = visitors.get(d.tournament.code) ?? { ...d.tournament, visitors: 0 }
      v.visitors += d.visitors
      visitors.set(d.tournament.code, v)
    }
    return {
      from,
      to,
      sponsors: rows.map((r) => ({
        name: r.sponsor,
        views: r._sum.views ?? 0,
        tvSeconds: r._sum.tvSeconds ?? 0,
        clicks: r._sum.clicks ?? 0,
      })),
      tournaments: [...visitors.values()],
    }
  }
}
