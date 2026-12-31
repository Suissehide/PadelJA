import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  CANCELLABLE,
  type CancellationReport,
  canCancelTournament,
  canPostponeTournament,
  ON_SITE_METHODS,
  POSTPONABLE,
  printName,
} from '@padelja/shared'
import type { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { REFUND_REASONS } from '../payments/payments.mails'
import { PaymentsService, REFUNDABLE } from '../payments/payments.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { RegistrationsService } from '../registrations/registrations.service'
import { SharesService } from '../registrations/shares.service'
import { NoticesService } from './notices.service'
import { daysBetween, shiftParis } from './shift'

const isoDay = (d: Date) => d.toISOString().slice(0, 10)
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
type Scope = { id: string } | { tournamentId: string }
const conflict = (code: string, message: string) => new ConflictException({ code, message })
/** Argent sur place qui compte encore (« offert » n'est pas de l'argent). */
const ON_SITE = { method: { in: [...ON_SITE_METHODS] }, status: { in: [...REFUNDABLE] } }

/**
 * Annuler ou reporter un tournoi (PJA-125). Le changement est fait d'un bloc en base ; les
 * remboursements Stripe et les messages aux joueurs partent ensuite en tâches de fond, rejouables.
 */
@Injectable()
export class CancellationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly registrations: RegistrationsService,
    private readonly shares: SharesService,
    private readonly notices: NoticesService,
    private readonly live: LiveGateway,
  ) {}

  async cancelTournament(
    tournamentId: string,
    userId: string,
    input: { reason: string; sms: boolean },
  ) {
    const t = await this.load(tournamentId)
    if (!canCancelTournament(t.status))
      throw conflict('NOT_CANCELLABLE', 'Ce tournoi ne peut pas être annulé')
    const done = await this.prisma.$transaction(async (tx) => {
      // Écriture conditionnelle : deux clics simultanés n'annulent qu'une fois
      const { count } = await tx.tournament.updateMany({
        where: { id: tournamentId, status: { in: [...CANCELLABLE] } },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: input.reason,
          // Départ de la purge RGPD, comme un tournoi archivé
          archivedAt: new Date(),
        },
      })
      if (!count) throw conflict('NOT_CANCELLABLE', 'Ce tournoi ne peut pas être annulé')
      return this.close(tx, { tournamentId }, input.reason, REFUND_REASONS.tournament)
    })
    await this.registrations.log(tournamentId, userId, 'tournament.cancelled', {
      from: t.status,
      reason: input.reason,
      withdrawn: done.ids.length,
      refunded: done.refunding,
    })
    await this.after(tournamentId, userId, 'CANCELLED', done, input)
    return { withdrawn: done.ids.length, refunding: done.refunding }
  }

  /** Une seule épreuve : le reste du tournoi continue. */
  async cancelEvent(
    tournamentId: string,
    eventId: string,
    userId: string,
    input: { reason: string; sms: boolean },
  ) {
    const t = await this.load(tournamentId)
    if (!canCancelTournament(t.status) && t.status !== 'DRAFT')
      throw conflict('NOT_CANCELLABLE', 'Cette épreuve ne peut pas être annulée')
    const done = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.event.updateMany({
        where: { id: eventId, tournamentId, cancelledAt: null },
        data: { cancelledAt: new Date(), cancelReason: input.reason },
      })
      if (!count) throw conflict('NOT_CANCELLABLE', 'Cette épreuve ne peut pas être annulée')
      return this.close(tx, { id: eventId }, input.reason, REFUND_REASONS.cancelled)
    })
    await this.registrations.log(tournamentId, userId, 'event.cancelled', {
      eventId,
      reason: input.reason,
      withdrawn: done.ids.length,
      refunded: done.refunding,
    })
    await this.after(tournamentId, userId, 'EVENT_CANCELLED', done, input)
    return { withdrawn: done.ids.length, refunding: done.refunding }
  }

  /**
   * Mise à la corbeille d'un tournoi publié : mêmes désistements, remboursements et messages. Les
   * épreuves et les matchs restent tels quels, le tournoi peut être restauré.
   */
  async cancelForTrash(tournamentId: string, userId: string, reason: string) {
    const done = await this.prisma.$transaction((tx) =>
      this.withdrawAll(tx, { tournamentId }, REFUND_REASONS.tournament),
    )
    await this.after(tournamentId, userId, 'CANCELLED', done, { reason, sms: false })
    return { withdrawn: done.ids.length, refunding: done.refunding }
  }

  /**
   * Report : inscriptions et paiements gardés, chaque joueur confirme ou se désiste (remboursé). Les
   * tableaux déjà publiés repassent en « inscriptions closes » : des paires peuvent partir.
   */
  async postpone(
    tournamentId: string,
    userId: string,
    input: { startsOn: string; endsOn?: string; reason: string; sms: boolean },
  ) {
    const t = await this.load(tournamentId)
    const refused = () =>
      conflict('NOT_POSTPONABLE', 'Ce tournoi ne peut pas être reporté : des matchs ont commencé')
    if (!canPostponeTournament(t.status)) throw refused()
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    if (input.startsOn < today) throw conflict('PAST_DATE', 'La nouvelle date est déjà passée')
    const days = daysBetween(t.startsOn, day(input.startsOn))
    const endsOn = input.endsOn
      ? day(input.endsOn)
      : new Date(t.endsOn.getTime() + days * 86_400_000)
    if (!days && endsOn.getTime() === t.endsOn.getTime())
      throw conflict('SAME_DATE', 'Choisis une date différente')

    const ids = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.tournament.updateMany({
        where: { id: tournamentId, status: { in: [...POSTPONABLE] }, startsOn: t.startsOn },
        data: {
          startsOn: day(input.startsOn),
          endsOn,
          postponedAt: new Date(),
          postponedFrom: t.startsOn,
          postponeReason: input.reason,
          // Fermetures de pistes notées pour les anciens jours
          courtClosures: [],
          ...(t.status === 'DRAWS_PUBLISHED' && { status: 'REGISTRATION_CLOSED' as const }),
        },
      })
      if (!count) throw refused()
      const events = await tx.event.findMany({ where: { tournamentId, cancelledAt: null } })
      for (const e of events)
        await tx.event.update({
          where: { id: e.id },
          data: {
            startsAt: e.startsAt && shiftParis(e.startsAt, days),
            registrationClosesAt:
              e.registrationClosesAt && shiftParis(e.registrationClosesAt, days),
            // Un cut déjà fait n'est pas refait
            cutAt: e.cutDoneAt ? e.cutAt : e.cutAt && shiftParis(e.cutAt, days),
          },
        })
      // Horaires des anciens jours : le planning est à refaire
      await tx.match.updateMany({
        where: {
          stage: { event: { tournamentId } },
          status: { in: ['PENDING', 'READY', 'CALLED'] },
        },
        data: {
          scheduledAt: null,
          courtId: null,
          scheduleLocked: false,
          version: { increment: 1 },
        },
      })
      const regs = await tx.registration.findMany({
        where: { event: { tournamentId }, status: { not: 'WITHDRAWN' } },
        select: { id: true },
      })
      const kept = regs.map((r) => r.id)
      await tx.registration.updateMany({
        where: { id: { in: kept } },
        data: { postponeAskedAt: new Date() },
      })
      await tx.registrationShare.updateMany({
        where: { registrationId: { in: kept } },
        data: { postponeConfirmedAt: null },
      })
      return kept
    })
    // Chaque joueur répond depuis le lien de sa part : elles existent toutes, même sans paiement
    for (const id of ids) await this.shares.sync(id)
    await this.registrations.log(tournamentId, userId, 'tournament.postponed', {
      from: isoDay(t.startsOn),
      to: input.startsOn,
      reason: input.reason,
      asked: ids.length,
    })
    await this.notices.queue({
      tournamentId,
      userId,
      kind: 'POSTPONED',
      registrationIds: ids,
      reason: input.reason,
      sms: input.sms,
    })
    this.live.publish(tournamentId, 'schedule.changed')
    return { asked: ids.length }
  }

  /** Remboursements refusés par Stripe : nouvel essai. */
  async retryRefunds(tournamentId: string, userId: string) {
    await this.load(tournamentId)
    await this.payments.refundMarked(tournamentId, userId)
    return this.report(tournamentId)
  }

  async report(tournamentId: string): Promise<CancellationReport> {
    const t = await this.load(tournamentId)
    const inTournament = { registration: { event: { tournamentId } } }
    const [marked, onSite, asked, log] = await Promise.all([
      this.prisma.payment.findMany({
        where: { ...inTournament, refundDueAt: { not: null } },
        include: { registration: { include: { team: withPlayers } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.findMany({
        where: {
          ...ON_SITE,
          registration: {
            status: 'WITHDRAWN',
            event: { tournamentId },
            OR: [{ event: { cancelledAt: { not: null } } }, { postponeAskedAt: { not: null } }],
          },
        },
      }),
      t.postponedAt
        ? this.prisma.registration.findMany({
            where: { event: { tournamentId }, postponeAskedAt: { gte: t.postponedAt } },
            include: { event: true, shares: { include: { player: true } } },
            orderBy: { createdAt: 'asc' },
          })
        : [],
      this.prisma.tournamentLog.findFirst({
        where: {
          tournamentId,
          action: {
            in: [
              'tournament.cancelled',
              'tournament.postponed',
              'event.cancelled',
              'players.notified',
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ])
    const owed = marked.filter((p) => (REFUNDABLE as readonly string[]).includes(p.status))
    const failed = owed.filter((p) => p.refundError)
    const active = asked.filter((r) => r.status !== 'WITHDRAWN')
    const waiting = active.filter((r) => r.shares.some((s) => !s.postponeConfirmedAt))
    return {
      cancelled: t.cancelledAt ? { at: t.cancelledAt.toISOString(), reason: t.cancelReason } : null,
      postponed:
        t.postponedAt && t.postponedFrom
          ? {
              at: t.postponedAt.toISOString(),
              from: isoDay(t.postponedFrom),
              reason: t.postponeReason,
              confirmed: active.length - waiting.length,
              waiting: waiting.length,
              withdrawn: asked.length - active.length,
              waitingPlayers: waiting.flatMap((r) =>
                r.shares
                  .filter((s) => !s.postponeConfirmedAt)
                  .map((s) => ({ player: printName(s.player, false), event: eventLabel(r.event) })),
              ),
            }
          : null,
      notice:
        log?.action === 'players.notified'
          ? (log.details as unknown as CancellationReport['notice'])
          : null,
      refunds: {
        total: marked.length,
        done: marked.filter((p) => p.status === 'REFUNDED').length,
        pending: owed.length - failed.length,
        refundedCents: marked.reduce((n, p) => n + p.refundedCents, 0),
        failed: failed.map((p) => ({
          paymentId: p.id,
          team: p.registration.team.members.map((m) => printName(m.player, false)).join(' / '),
          amountCents: p.amountCents - p.refundedCents,
          error: p.refundError ?? '',
        })),
      },
      onSite: {
        payments: onSite.length,
        cents: onSite.reduce((n, p) => n + p.amountCents - p.refundedCents, 0),
      },
    }
  }

  // ---------- Réponse des joueurs à un report ----------

  /** « Je serai là » : la part de ce joueur, ou toute la paire depuis le lien de gestion. */
  async confirmPostponed(registrationId: string, shareId: string | null) {
    const { count } = await this.prisma.registrationShare.updateMany({
      where: {
        registrationId,
        postponeConfirmedAt: null,
        registration: { postponeAskedAt: { not: null }, status: { not: 'WITHDRAWN' } },
        ...(shareId && { id: shareId }),
      },
      data: { postponeConfirmedAt: new Date() },
    })
    if (count) await this.logAnswer(registrationId, 'postpone.confirmed')
  }

  /**
   * Un joueur ne peut pas à la nouvelle date : la paire est désistée et remboursée en totalité, quel que
   * soit le délai du club. Rend `false` si la paire avait déjà confirmé (règles normales du club).
   */
  async withdrawPostponed(registrationId: string, shareId: string | null) {
    const reg = await this.prisma.registration.findUniqueOrThrow({
      where: { id: registrationId },
      include: { shares: true, event: true },
    })
    if (!reg.postponeAskedAt || !reg.shares.some((s) => !s.postponeConfirmedAt)) return false
    const { tournamentId } = reg.event
    await this.registrations.withdraw(tournamentId, reg.eventId, reg.id, null, true)
    const refunding = await this.payments.markForRefund(
      this.prisma,
      [reg.id],
      REFUND_REASONS.postponed,
    )
    if (refunding) await this.payments.startRefunds(tournamentId, null)
    // L'autre joueur l'apprend : sa paire n'est plus inscrite
    if (reg.shares.length > 1)
      await this.notices.queue({
        tournamentId,
        userId: null,
        kind: 'PARTNER_OUT',
        registrationIds: [reg.id],
        reason: null,
        sms: false,
        exceptShareId: shareId ?? reg.shares[0]?.id,
      })
    return true
  }

  private async logAnswer(registrationId: string, action: string) {
    const reg = await this.prisma.registration.findUniqueOrThrow({
      where: { id: registrationId },
      select: { event: { select: { tournamentId: true } } },
    })
    await this.registrations.log(reg.event.tournamentId, null, action, { registrationId })
  }

  // ---------- Commun ----------

  /** Désiste tout le monde et marque les paiements en ligne à rembourser. */
  private async withdrawAll(tx: Prisma.TransactionClient, event: Scope, refundReason: string) {
    const regs = await tx.registration.findMany({
      where: { event, status: { not: 'WITHDRAWN' } },
      select: { id: true },
    })
    const ids = regs.map((r) => r.id)
    await tx.registration.updateMany({
      where: { id: { in: ids } },
      data: { status: 'WITHDRAWN', offerExpiresAt: null, waitlistRank: null, wildcardNumber: null },
    })
    return { ids, refunding: await this.payments.markForRefund(tx, ids, refundReason) }
  }

  /** Ferme les épreuves : tout le monde désisté, matchs pas terminés arrêtés. */
  private async close(
    tx: Prisma.TransactionClient,
    event: Scope,
    reason: string,
    refundReason: string,
  ) {
    const done = await this.withdrawAll(tx, event, refundReason)
    await tx.event.updateMany({
      where: { ...event, cancelledAt: null },
      data: { cancelledAt: new Date(), cancelReason: reason },
    })
    await tx.match.updateMany({
      where: {
        stage: { event },
        status: { in: ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'] },
      },
      data: { status: 'NOT_PLAYED', scheduledAt: null, courtId: null, version: { increment: 1 } },
    })
    return done
  }

  private async after(
    tournamentId: string,
    userId: string,
    kind: 'CANCELLED' | 'EVENT_CANCELLED',
    done: { ids: string[]; refunding: number },
    input: { reason: string; sms: boolean },
  ) {
    if (done.refunding) await this.payments.startRefunds(tournamentId, userId)
    if (done.ids.length)
      await this.notices.queue({
        tournamentId,
        userId,
        kind,
        registrationIds: done.ids,
        reason: input.reason,
        sms: input.sms,
      })
    this.live.publish(tournamentId, 'schedule.changed')
  }

  private async load(id: string) {
    const t = await this.prisma.tournament.findUnique({ where: { id } })
    if (!t) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    return t
  }
}

const withPlayers = {
  include: {
    members: { include: { player: true }, orderBy: { position: 'asc' as const } },
  },
}
