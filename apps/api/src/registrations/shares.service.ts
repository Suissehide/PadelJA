import { randomBytes } from 'node:crypto'
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { sportingYearOf } from '@padelja/fft-rules'
import { pickLocale } from '@padelja/shared'
import { loadEnv } from '../config/env'
import type { RateKind } from '../generated/prisma/client'
import { MailService } from '../mail/mail.service'
import { isPayable } from '../payments/payable'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel, shareMail } from '../public/registration.mails'
import { autoRate, shareBalances } from './shares'

const conflict = (code: string, message: string) => new ConflictException({ code, message })
export const newPayToken = () => randomBytes(24).toString('base64url')

/**
 * Parts des joueurs : une par joueur de la paire, au tarif appliqué d'office (membre du club,
 * jeune) ou choisi par le JAP. Une part déjà réglée garde son prix : on ne change pas après coup
 * ce qu'un joueur a payé.
 */
@Injectable()
export class SharesService {
  private readonly logger = new Logger('Parts')
  private readonly env = loadEnv()

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Parts d'une inscription avec ce que chacune a reçu. */
  async balances(registrationId: string) {
    const reg = await this.prisma.registration.findUniqueOrThrow({
      where: { id: registrationId },
      include: {
        shares: { include: { player: true, rate: true }, orderBy: { createdAt: 'asc' } },
        payments: true,
        team: { include: { members: true } },
      },
    })
    const position = (playerId: string) =>
      reg.team.members.find((m) => m.playerId === playerId)?.position ?? 9
    const shares = [...reg.shares].sort((a, b) => position(a.playerId) - position(b.playerId))
    const balances = shareBalances(shares, reg.payments)
    return shares.map((s, i) => ({ ...s, ...(balances[i] as (typeof balances)[number]) }))
  }

  /** Toutes les parts réglées : la place peut être confirmée. */
  async fullyPaid(registrationId: string) {
    const b = await this.balances(registrationId)
    return b.length > 0 && b.every((s) => s.remainingCents === 0)
  }

  /**
   * E-mail à chaque joueur concerné avec le lien de sa part (ou, pour une relance, le lien de la
   * part restante). Sans e-mail connu pour ce joueur, on se rabat sur le contact de l'inscription.
   */
  async notify(
    registrationId: string,
    kind: 'PAY' | 'PAIRED' | 'PARTNER_PAID' | 'REMINDER',
    only?: (s: { id: string; remainingCents: number; playerId: string }) => boolean,
  ) {
    const reg = await this.prisma.registration.findUniqueOrThrow({
      where: { id: registrationId },
      include: { event: { include: { tournament: { include: { club: true } } } } },
    })
    const shares = await this.balances(registrationId)
    const payable = isPayable(reg.event, reg.event.tournament.club) && !!reg.offerExpiresAt
    const fee = reg.event.tournament.club.feePaidByPlayer ? this.env.PLATFORM_FEE_CENTS : 0
    const players = shares.map((s) => `${s.player.firstName} ${s.player.lastName}`)
    const unpaid = shares.filter((s) => s.remainingCents > 0)
    for (const s of shares.filter((x) => !only || only(x))) {
      const to = s.email ?? s.player.email ?? reg.contactEmail
      if (!to) continue
      // Relance : le joueur qui a payé reçoit le lien de la part qui manque
      const target = kind === 'REMINDER' ? unpaid[0] : s
      if (!target) continue
      const amount =
        kind === 'REMINDER'
          ? unpaid.reduce((n, x) => n + x.remainingCents + fee, 0)
          : target.remainingCents
            ? target.remainingCents + fee
            : null
      await this.mail
        .send(
          shareMail(
            to,
            {
              kind,
              tournament: reg.event.tournament.name,
              event: eventLabel(reg.event),
              players,
              amountCents: payable ? amount : null,
              payBefore: payable ? reg.offerExpiresAt : null,
              status: reg.status,
              url: `${this.env.APP_URL}/inscription/payer/${target.payToken}`,
            },
            pickLocale(reg.locale),
          ),
        )
        .catch((error) => this.logger.error('E-mail de part non envoyé', error))
    }
  }

  /** Une part par joueur de la paire, prix recalculés (sauf parts choisies par le JAP ou réglées). */
  async sync(registrationId: string) {
    const reg = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        team: { include: { members: { include: { player: true } } } },
        shares: { include: { payments: true } },
        payments: true,
        event: { include: { rates: true, tournament: { include: { club: true } } } },
      },
    })
    if (!reg) return
    const { event } = reg
    const year = sportingYearOf(event.tournament.startsOn)
    const players = reg.team.members.map((m) => m.player)
    // Joueur sorti de la paire : sa part disparaît, ses paiements restent à la paire
    const gone = reg.shares.filter((s) => !players.some((p) => p.id === s.playerId))
    if (gone.length)
      await this.prisma.registrationShare.deleteMany({
        where: { id: { in: gone.map((s) => s.id) } },
      })
    const balances = shareBalances(reg.shares, reg.payments)
    for (const player of players) {
      const share = reg.shares.find((s) => s.playerId === player.id)
      const auto = autoRate(event.priceCents, event.rates, player, event.tournament.club, year)
      if (!share) {
        await this.prisma.registrationShare.create({
          data: {
            registrationId,
            playerId: player.id,
            rateId: auto.rateId,
            priceCents: auto.priceCents,
            email: player.email,
            payToken: newPayToken(),
          },
        })
        continue
      }
      const paid = (balances.find((b) => b.id === share.id)?.paidCents ?? 0) > 0
      if (share.rateManual || paid) continue
      if (share.rateId !== auto.rateId || share.priceCents !== auto.priceCents)
        await this.prisma.registrationShare.update({
          where: { id: share.id },
          data: { rateId: auto.rateId, priceCents: auto.priceCents },
        })
    }
  }

  async syncEvent(eventId: string) {
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { not: 'WITHDRAWN' } },
      select: { id: true },
    })
    for (const r of regs) await this.sync(r.id)
  }

  /** Tarifs réduits de l'épreuve, remplacés en bloc ; les parts non réglées suivent. */
  async setRates(
    eventId: string,
    rates: { id?: string; label: string; kind: RateKind; priceCents: number }[],
  ) {
    const existing = await this.prisma.eventRate.findMany({ where: { eventId } })
    const keep = new Set(rates.map((r) => r.id).filter(Boolean))
    await this.prisma.eventRate.deleteMany({
      where: { eventId, id: { in: existing.filter((r) => !keep.has(r.id)).map((r) => r.id) } },
    })
    for (const [position, r] of rates.entries()) {
      const data = { label: r.label, kind: r.kind, priceCents: r.priceCents, position }
      if (r.id && existing.some((x) => x.id === r.id))
        await this.prisma.eventRate.update({ where: { id: r.id }, data })
      else await this.prisma.eventRate.create({ data: { ...data, eventId } })
    }
    await this.syncEvent(eventId)
    return this.rates(eventId)
  }

  rates(eventId: string) {
    return this.prisma.eventRate.findMany({
      where: { eventId },
      orderBy: { position: 'asc' },
      select: { id: true, label: true, kind: true, priceCents: true },
    })
  }

  /** Tarif choisi par le JAP pour un joueur (null : retour au tarif d'office). */
  async setShareRate(tournamentId: string, shareId: string, rateId: string | null) {
    const share = await this.prisma.registrationShare.findFirst({
      where: { id: shareId, registration: { event: { tournamentId } } },
      include: { registration: { include: { event: { include: { rates: true } } } } },
    })
    if (!share) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Part introuvable' })
    const { event } = share.registration
    if (rateId === null) {
      await this.prisma.registrationShare.update({
        where: { id: shareId },
        data: { rateManual: false },
      })
      await this.sync(share.registrationId)
      return
    }
    const rate = rateId === 'BASE' ? null : event.rates.find((r) => r.id === rateId)
    if (rateId !== 'BASE' && !rate)
      throw conflict('UNKNOWN_RATE', 'Ce tarif n’existe pas dans l’épreuve')
    await this.prisma.registrationShare.update({
      where: { id: shareId },
      data: {
        rateManual: true,
        rateId: rate?.id ?? null,
        priceCents: rate?.priceCents ?? event.priceCents,
      },
    })
  }
}
