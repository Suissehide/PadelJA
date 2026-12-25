import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  formatMoney,
  INTL,
  type Locale,
  printName,
  translate,
  translateHidden,
  translateLabel,
  tvConfigSchema,
} from '@padelja/shared'
import QRCode from 'qrcode'
import { loadEnv } from '../config/env'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import {
  type PodiumFormat,
  type PosterFormat,
  type PosterTemplate,
  podiumPng,
  posterPng,
} from './podium'
import { RankingService } from './ranking.service'

/** Visuel podium d'une épreuve terminée (PJA-76), noms filtrés comme sur la page publique (PJA-52). */
@Injectable()
export class PodiumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ranking: RankingService,
  ) {}

  async png(code: string, eventId: string | undefined, format: PodiumFormat, locale: Locale) {
    const t = await this.prisma.tournament.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true },
    })
    if (!t || t.status === 'DRAFT' || t.deletedAt)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const { events } = await this.ranking.ranking(t.id)
    const event = eventId ? events.find((e) => e.eventId === eventId) : events[0]
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    const rows = event.rows.filter((r) => r.from <= 3)
    if (!rows.some((r) => r.from === 1) || event.problems.some((p) => p.includes('non terminé')))
      throw new ConflictException({
        code: 'NOT_FINISHED',
        message: 'Le podium sera disponible à la fin de l’épreuve',
      })
    const year = t.startsOn.getFullYear()
    return podiumPng(
      {
        tournament: t.name,
        club: t.club.name,
        color: t.club.color,
        event: translateLabel(locale, event.label),
        date: t.startsOn.toLocaleDateString(INTL[locale], {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        rows: rows.map((r) => ({
          place: r.from,
          names: translateHidden(
            locale,
            r.players
              .map((p) =>
                printName({ ...p, ranking: null } as Parameters<typeof printName>[0], true, year),
              )
              .join(' / '),
          ),
        })),
      },
      format,
      locale,
    )
  }

  /**
   * Affiche d'annonce (PJA-104), toujours régénérée depuis le tournoi : nom, dates, épreuves et prix,
   * date limite, QR vers l'inscription, couleur du club et partenaires en Club Pro.
   */
  async posterPng(code: string, format: PosterFormat, template: PosterTemplate, locale: Locale) {
    const t = await this.prisma.tournament.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true, events: { orderBy: { createdAt: 'asc' } } },
    })
    if (!t || t.status === 'DRAFT' || t.deletedAt)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const url = `${loadEnv().APP_URL}/inscription/${t.code}`
    const qr = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
    const day = (d: Date, year = false) =>
      d.toLocaleDateString(INTL[locale], {
        timeZone: 'Europe/Paris',
        day: 'numeric',
        month: 'long',
        ...(year ? { year: 'numeric' } : {}),
      })
    const same = t.startsOn.getTime() === t.endsOn.getTime()
    const closes = t.events
      .map((e) => e.cutAt ?? e.registrationClosesAt)
      .filter((d): d is Date => !!d)
      .sort((a, b) => a.getTime() - b.getTime())[0]
    const tv = t.club.pro ? tvConfigSchema.safeParse(t.club.tvConfig) : null
    return posterPng(
      {
        tournament: t.name,
        club: t.club.name,
        color: t.club.color,
        dates: same
          ? day(t.startsOn, true)
          : translate(locale, 'visuel.dates', {
              a:
                t.startsOn.getMonth() === t.endsOn.getMonth()
                  ? t.startsOn.getDate()
                  : day(t.startsOn),
              b: day(t.endsOn, true),
            }),
        events: t.events.map((e) => ({
          label: translateLabel(locale, eventLabel(e)),
          price: e.priceCents ? formatMoney(locale, e.priceCents) : '',
        })),
        deadline: closes ? translate(locale, 'visuel.avantLe', { date: day(closes) }) : null,
        url,
        qr: Array.from({ length: qr.size }, (_, r) =>
          Array.from({ length: qr.size }, (_, c) => qr.get(r, c) === 1),
        ),
        sponsors: tv?.success ? tv.data.sponsors.map((s) => s.name) : [],
      },
      format,
      template,
      locale,
    )
  }
}
