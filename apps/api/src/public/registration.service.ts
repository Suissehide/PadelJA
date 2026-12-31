import { randomBytes } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { type AgeGroup, type EntryPlayer, entryIssues, sportingYearOf } from '@padelja/fft-rules'
import {
  type AvailabilitySlots,
  canEditEvents,
  type Locale,
  MIN_FILL_MS,
  type OnlineRegistrationInput,
  pairWeight,
  refundPolicyText,
} from '@padelja/shared'
import { z } from 'zod'
import { CancellationService } from '../cancellation/cancellation.service'
import { brandOf } from '../clubs/clubs.service'
import { isOnline } from '../common/online'
import { loadEnv } from '../config/env'
import { type Event, Prisma, type Tournament } from '../generated/prisma/client'
import { MailService } from '../mail/mail.service'
import { isPayable, payHours } from '../payments/payable'
import { PaymentsService } from '../payments/payments.service'
import { PrismaService } from '../prisma/prisma.service'
import { RegistrationsService } from '../registrations/registrations.service'
import { SharesService } from '../registrations/shares.service'
import { eventLabel, pendingMail, registrationMail } from './registration.mails'

const MAIN = ['CONFIRMED', 'WILDCARD'] as const
const label = eventLabel
const conflict = (code: string, message: string) => new ConflictException({ code, message })
const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/** Inscriptions ouvertes : tournoi « inscriptions ouvertes » et date limite de l'épreuve pas passée. */
const isOpen = (
  t: Pick<Tournament, 'status'>,
  e: Pick<Event, 'registrationClosesAt' | 'cancelledAt'>,
) =>
  t.status === 'REGISTRATION_OPEN' &&
  !e.cancelledAt &&
  (!e.registrationClosesAt || e.registrationClosesAt > new Date())

/**
 * Inscription en ligne d'une paire, sans compte (PJA-53) : formulaire public par épreuve, places
 * restantes, lien de gestion envoyé par e-mail pour modifier le contact ou se désister.
 */
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger('Inscriptions')
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly registrations: RegistrationsService,
    private readonly mail: MailService,
    private readonly payments: PaymentsService,
    private readonly shares: SharesService,
    private readonly cancellation: CancellationService,
  ) {}

  /**
   * Fiche d'un joueur déjà inscrit dans le club organisateur, retrouvée par sa licence : seulement
   * ce que le formulaire demande (ni contact, ni club), et rien si le joueur a masqué son nom.
   */
  async knownPlayer(code: string, licence: string) {
    const t = await this.prisma.tournament.findUnique({ where: { code } })
    const unknown = new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Licence inconnue du club',
    })
    if (!isOnline(t)) throw unknown
    const p = await this.prisma.player.findUnique({
      where: { clubId_licence: { clubId: t.clubId, licence } },
    })
    if (p?.hideName) throw unknown
    if (p)
      return {
        firstName: p.firstName,
        lastName: p.lastName,
        sex: p.sex,
        birthYear: p.birthYear,
        ranking: p.ranking,
      }
    // Pas encore venu au club : profil joueur Padel JA, si le joueur l'a partagé
    const profile = await this.prisma.playerProfile.findFirst({
      where: { licence, shareWithClubs: true, sex: { not: null } },
      orderBy: { updatedAt: 'desc' },
    })
    if (!profile?.sex) throw unknown
    return {
      firstName: profile.firstName,
      lastName: profile.lastName,
      sex: profile.sex,
      birthYear: profile.birthYear,
      ranking: profile.ranking,
    }
  }

  /** Épreuves du tournoi avec places restantes, liste d'attente et date limite. */
  async page(code: string, locale: Locale) {
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      include: {
        club: true,
        events: {
          orderBy: { createdAt: 'asc' },
          include: {
            registrations: { select: { status: true } },
            rates: { orderBy: { position: 'asc' } },
          },
        },
      },
    })
    if (!isOnline(t))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    return {
      tournament: {
        code: t.code,
        name: t.name,
        clubName: t.club.name,
        startsOn: isoDay(t.startsOn),
        endsOn: isoDay(t.endsOn),
        refundPolicy: t.events.some((e) => isPayable(e, t.club))
          ? refundPolicyText(t.club.refundDeadlineDays, t.club.refundRetainedCents, locale)
          : null,
      },
      events: t.events.map((e) => eventView(t, e)),
      brand: brandOf(t.club),
    }
  }

  /** Recherche de tournois (PJA-97) : tournois publiés à venir, filtrés par ville, catégorie, genre et date. */
  async search(q: {
    city?: string
    category?: string
    gender?: 'MEN' | 'WOMEN' | 'MIXED'
    from?: string
    clubId?: string
  }) {
    const from = q.from ? new Date(q.from) : new Date(new Date().toISOString().slice(0, 10))
    const eventFilter = {
      ...(q.category ? { category: q.category } : {}),
      ...(q.gender ? { gender: q.gender } : {}),
    }
    const list = await this.prisma.tournament.findMany({
      where: {
        status: { in: ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED'] },
        endsOn: { gte: from },
        anonymizedAt: null,
        deletedAt: null,
        ...(q.clubId ? { clubId: q.clubId } : {}),
        ...(q.city ? { club: { city: { contains: q.city, mode: 'insensitive' } } } : {}),
        events: { some: eventFilter },
      },
      orderBy: { startsOn: 'asc' },
      take: 100,
      include: {
        club: true,
        events: {
          where: eventFilter,
          orderBy: { createdAt: 'asc' },
          include: {
            registrations: { select: { status: true } },
            rates: { orderBy: { position: 'asc' } },
          },
        },
      },
    })
    return list.map((t) => ({
      tournament: {
        code: t.code,
        name: t.name,
        clubName: t.club.name,
        city: t.club.city,
        startsOn: isoDay(t.startsOn),
        endsOn: isoDay(t.endsOn),
        refundPolicy: null,
      },
      events: t.events.map((e) => eventView(t, e)),
    }))
  }

  /**
   * Pourquoi un code ne mène à aucun tournoi : supprimé par le club (page « annulé », gardée sans limite
   * de temps), ou inconnu (code mal tapé : tournoi publié au code voisin d'un caractère). Brouillon
   * supprimé jamais publié : « introuvable », personne d'extérieur ne le connaissait.
   */
  async state(raw: string) {
    const code = raw
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, '')
      .slice(0, 12)
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      include: { club: true },
    })
    if (t && t.status !== 'DRAFT' && !t.anonymizedAt) {
      const cancelledAt = t.cancelledAt ?? t.deletedAt
      if (!cancelledAt) return { state: 'OK' as const, code }
      const refunded = await this.prisma.payment.count({
        where: {
          registration: { event: { tournamentId: t.id } },
          OR: [{ refundedCents: { gt: 0 } }, { refundDueAt: { not: null } }],
        },
      })
      return {
        state: 'CANCELLED' as const,
        code,
        name: t.name,
        clubId: t.clubId,
        clubName: t.club.name,
        clubLogoUrl: t.club.logoUrl,
        cancelledAt: cancelledAt.toISOString(),
        reason: t.cancelReason ?? t.deleteReason,
        refunded: refunded > 0,
        others: (await this.search({ clubId: t.clubId })).slice(0, 3),
      }
    }
    const published = await this.prisma.tournament.findMany({
      where: { status: { notIn: ['DRAFT', 'CANCELLED'] }, deletedAt: null, anonymizedAt: null },
      orderBy: { startsOn: 'desc' },
      select: { code: true, name: true, startsOn: true, club: { select: { name: true } } },
    })
    // ponytail: balayage de tous les codes publiés, index trigramme si le volume l'exige
    const near = published.find((x) => oneEditApart(x.code, code))
    return {
      state: 'NOT_FOUND' as const,
      code,
      suggestion: near
        ? {
            code: near.code,
            name: near.name,
            clubName: near.club.name,
            startsOn: isoDay(near.startsOn),
          }
        : null,
    }
  }

  /** Fichier .ics d'un tournoi, pour « Ajouter à mon agenda » (PJA-97). */
  async ics(code: string) {
    const t = await this.prisma.tournament.findUnique({ where: { code }, include: { club: true } })
    if (!isOnline(t))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '')
    const esc = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Padel JA//FR',
      'BEGIN:VEVENT',
      `UID:tournoi-${t.id}@padelja`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${day(t.startsOn)}`,
      `DTEND;VALUE=DATE:${day(new Date(t.endsOn.getTime() + 86_400_000))}`,
      `SUMMARY:${esc(`Padel · ${t.name}`)}`,
      `LOCATION:${esc([t.club.name, t.club.address, t.club.city].filter(Boolean).join(', '))}`,
      `URL:${this.appUrl}/inscription/${t.code}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n')
  }

  async register(eventId: string, input: OnlineRegistrationInput, locale: Locale) {
    // Anti-robot léger : champ caché rempli ou formulaire envoyé trop vite
    if (input.website || input.elapsedMs < MIN_FILL_MS)
      throw new BadRequestException({ code: 'REJECTED', message: 'Envoi refusé, réessaie' })
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { tournament: { include: { club: true } } },
    })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    if (event.tournament.deletedAt || !isOpen(event.tournament, event))
      throw conflict('REGISTRATION_CLOSED', 'Les inscriptions de cette épreuve sont closes')
    // Retour à l'étape Paire : l'inscription envoyée est modifiée, tant que rien n'est payé
    const previous = input.replaceToken ? await this.changeable(input.replaceToken) : null
    if (previous?.payments.some((p) => !['PENDING', 'FAILED', 'CANCELLED'].includes(p.status)))
      throw conflict(
        'ALREADY_PAID',
        'Une part est déjà payée : contacte le juge-arbitre pour changer la paire',
      )
    const replaced = previous?.eventId === eventId ? previous : null
    const [a, b] = input.players
    const solo = !b
    if (b && a.licence === b.licence)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Les deux joueurs ont la même licence',
      })
    // Un joueur déjà connu du club garde sa fiche (MOJA, JAP) : le formulaire public ne la réécrit pas
    const clubId = event.tournament.clubId
    const players = await Promise.all(
      input.players.map(
        async (p) =>
          (await this.prisma.player.findUnique({
            where: { clubId_licence: { clubId, licence: p.licence } },
          })) ??
          this.prisma.player.create({
            data: { clubId, ...p, lastName: p.lastName.toUpperCase(), source: 'ONLINE' },
          }),
      ),
    )
    // Contrôles (PJA-54) : une paire hors catégorie n'entre pas sans la validation du JAP.
    // Inscription seule : contrôlée quand le JA forme la paire.
    const reasons = solo
      ? []
      : entryIssues(
          {
            gender: event.gender,
            ageGroup: event.ageGroup as AgeGroup,
            sportingYear: sportingYearOf(event.tournament.startsOn),
            minPairWeight: event.minPairWeight,
          },
          players.map((pl, i) => {
            const p = input.players[i] ?? a
            return {
              name: `${pl.firstName} ${pl.lastName}`,
              sex: pl.sex,
              birthYear: pl.birthYear ?? p.birthYear ?? null,
              declaredRanking: p.ranking ?? null,
              knownRanking: pl.source === 'MOJA' ? pl.ranking : null,
            }
          }) as [EntryPlayer, EntryPlayer],
          event.tournament.rulesVersion,
        )
    const manageToken = replaced?.manageToken ?? randomBytes(24).toString('base64url')
    // Verrou par épreuve : deux paires sur la dernière place, une seule l'obtient (l'autre en attente)
    const reg = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))`
      const taken = await tx.registration.findFirst({
        where: {
          eventId,
          ...(replaced ? { id: { not: replaced.id } } : {}),
          status: { not: 'WITHDRAWN' },
          team: { members: { some: { playerId: { in: players.map((p) => p.id) } } } },
        },
      })
      if (taken)
        throw conflict('ALREADY_REGISTERED', 'Un de ces joueurs est déjà inscrit dans l’épreuve')
      const inMain = await tx.registration.count({
        where: { eventId, status: { in: [...MAIN] } },
      })
      // Une paire modifiée garde sa place (ou son rang d'attente)
      const kept = replaced && (MAIN as readonly string[]).includes(replaced.status)
      const full = !kept && inMain >= event.maxTeams - event.blockedSpots
      // Seul : ne prend pas de place tant que le JA ne l'a pas associé
      const status = solo
        ? 'SOLO'
        : reasons.length
          ? 'PENDING_VALIDATION'
          : full
            ? 'WAITLIST'
            : 'CONFIRMED'
      const data = {
        status,
        validationReasons: reasons,
        waitlistRank:
          status === 'WAITLIST'
            ? replaced?.status === 'WAITLIST'
              ? replaced.waitlistRank
              : 1e6
            : null,
        weight: solo ? null : pairWeight(players.map((p) => p.ranking)),
        contactEmail: input.email,
        contactPhone: input.phone,
        locale,
        availability: input.availability || null,
        availabilitySlots: input.availabilitySlots ?? Prisma.DbNull,
      } satisfies Prisma.RegistrationUncheckedUpdateInput
      const members = players.map((p, i) => ({ playerId: p.id, position: i + 1 }))
      if (replaced) {
        await tx.teamMember.deleteMany({ where: { teamId: replaced.teamId } })
        await tx.teamMember.createMany({
          data: members.map((m) => ({ ...m, teamId: replaced.teamId })),
        })
        return tx.registration.update({
          where: { id: replaced.id },
          // Plus de place tenue : le délai de paiement repart (ou disparaît)
          data: { ...data, offerExpiresAt: null },
        })
      }
      return tx.registration.create({
        data: {
          ...data,
          event: { connect: { id: eventId } },
          source: 'ONLINE',
          manageToken,
          team: { create: { members: { create: members } } },
        },
      })
    })
    // Une part par joueur ; chacun reçoit le lien de la sienne à son adresse
    await this.shares.sync(reg.id)
    const emails = [input.email, input.partnerEmail]
    for (const [i, player] of players.entries())
      if (emails[i])
        await this.prisma.registrationShare.updateMany({
          where: { registrationId: reg.id, playerId: player.id },
          data: { email: emails[i] },
        })
    await this.registrations.renumber(eventId)
    await this.registrations.log(
      event.tournamentId,
      null,
      replaced ? 'registration.edited' : 'registration.online',
      {
        registrationId: reg.id,
        status: reg.status,
        players: players.map((p) => `${p.lastName} ${p.firstName} (${p.licence})`),
      },
    )
    // Autre épreuve choisie en revenant au formulaire : l'ancienne inscription est désistée
    if (previous && !replaced)
      await this.registrations.withdraw(
        previous.event.tournamentId,
        previous.eventId,
        previous.id,
        null,
        true,
      )
    // Épreuve payante : la place est tenue jusqu'au paiement, puis rendue à la liste d'attente
    const payable = isPayable(event, event.tournament.club) && reg.status === 'CONFIRMED'
    const payBefore = payable ? new Date(Date.now() + payHours(event) * 3_600_000) : null
    if (payBefore) await this.registrations.hold(reg.id, payBefore)
    const saved = await this.prisma.registration.findUniqueOrThrow({ where: { id: reg.id } })
    if (reasons.length) await this.notifyJap(event, players, reasons)
    const manageUrl = `${this.appUrl}/inscription/gerer/${manageToken}`
    await this.mail
      .send(
        registrationMail(
          input.email,
          {
            tournament: event.tournament.name,
            event: label(event),
            players: players.map((p) => `${p.firstName} ${p.lastName}`),
            status: saved.status,
            waitlistRank: saved.waitlistRank,
            url: manageUrl,
            payBefore,
          },
          locale,
        ),
      )
      // L'inscription est faite : un e-mail perdu ne doit pas la faire échouer (le lien est aussi affiché)
      .catch((error) => this.logger.error('E-mail de confirmation non envoyé', error))
    // Le partenaire reçoit le lien de sa part (paiement par joueur)
    const partner = players[1]
    if (input.partnerEmail && partner)
      await this.shares.notify(reg.id, 'PAY', (x) => x.playerId === partner.id)
    return {
      status: saved.status,
      waitlistRank: saved.waitlistRank,
      manageUrl,
      paymentDue: !!payBefore,
    }
  }

  /** Prévient les JAP du tournoi qu'une inscription attend leur validation. */
  private async notifyJap(
    event: Event & { tournament: Tournament },
    players: { firstName: string; lastName: string }[],
    reasons: string[],
  ) {
    const japs = await this.prisma.tournamentReferee.findMany({
      where: { tournamentId: event.tournamentId, role: 'JAP' },
      select: { user: { select: { email: true } } },
    })
    if (!japs.length) return
    await this.mail
      .send(
        pendingMail(
          japs.map((j) => j.user.email),
          {
            tournament: event.tournament.name,
            event: label(event),
            players: players.map((p) => `${p.firstName} ${p.lastName}`),
            reasons,
            url: `${this.appUrl}/epreuve/${event.id}?tournamentId=${event.tournamentId}`,
          },
        ),
      )
      .catch((error) => this.logger.error('E-mail au JAP non envoyé', error))
  }

  async managed(token: string) {
    const reg = await this.byToken(token)
    const club = reg.event.tournament.club
    const shares = await this.shares.balances(reg.id)
    const fee = club.feePaidByPlayer ? loadEnv().PLATFORM_FEE_CENTS : 0
    const unpaid = shares.filter((x) => x.remainingCents > 0)
    const paid = shares.length > 0 && !unpaid.length
    return {
      tournament: reg.event.tournament.name,
      code: reg.event.tournament.code,
      eventLabel: label(reg.event),
      status: reg.status,
      waitlistRank: reg.waitlistRank,
      players: reg.team.members.map(({ player: p }) => ({
        firstName: p.firstName,
        lastName: p.lastName,
        licence: p.licence,
      })),
      email: reg.contactEmail,
      phone: reg.contactPhone,
      availability: reg.availability,
      availabilitySlots: reg.availabilitySlots as AvailabilitySlots,
      offerExpiresAt: reg.offerExpiresAt?.toISOString() ?? null,
      amountDueCents:
        reg.offerExpiresAt && !paid && isPayable(reg.event, club)
          ? unpaid.reduce((n, x) => n + x.remainingCents + fee, 0)
          : null,
      paid,
      shares: shares.map((x) => this.publicShare(x)),
      feeCents: fee,
      cancelled: isCancelled(reg.event),
      postponed: postponedView(reg, shares),
      canChange: reg.status !== 'WITHDRAWN' && canEditEvents(reg.event.tournament.status),
    }
  }

  async update(
    token: string,
    input: {
      email: string
      phone: string
      availability: string
      availabilitySlots: AvailabilitySlots
    },
  ) {
    const reg = await this.changeable(token)
    await this.prisma.registration.update({
      where: { id: reg.id },
      data: {
        contactEmail: input.email,
        contactPhone: input.phone,
        availability: input.availability || null,
        availabilitySlots: input.availabilitySlots ?? Prisma.DbNull,
      },
    })
    await this.registrations.log(reg.event.tournamentId, null, 'registration.contact', {
      registrationId: reg.id,
    })
    return this.managed(token)
  }

  /** Désistement par la paire : la première paire en attente prend la place. */
  async withdraw(token: string) {
    const reg = await this.changeable(token)
    // Tournoi reporté, nouvelle date pas encore confirmée : remboursement intégral
    if (await this.cancellation.withdrawPostponed(reg.id, null)) return this.managed(token)
    await this.registrations.withdraw(reg.event.tournamentId, reg.eventId, reg.id, null, true)
    await this.payments.refundWithdrawal(reg.id)
    return this.managed(token)
  }

  /** Tournoi reporté : la paire garde sa place à la nouvelle date. */
  async confirmPostponed(token: string) {
    const reg = await this.changeable(token)
    await this.cancellation.confirmPostponed(reg.id, null)
    return this.managed(token)
  }

  /** Réponse d'un joueur au report, depuis le lien de sa part. */
  async answerPostponed(payToken: string, keep: boolean) {
    const share = await this.shareByToken(payToken)
    const reg = share.registration
    if (reg.status === 'WITHDRAWN') throw conflict('WITHDRAWN', 'Inscription déjà désistée')
    if (keep) await this.cancellation.confirmPostponed(reg.id, share.id)
    else {
      if (!canEditEvents(reg.event.tournament.status))
        throw conflict('TOURNAMENT_LOCKED', 'Tableaux publiés : contacte le juge-arbitre')
      if (!(await this.cancellation.withdrawPostponed(reg.id, share.id)))
        throw conflict('ALREADY_ANSWERED', 'Ta paire a déjà confirmé la nouvelle date')
    }
    return this.sharePage(payToken)
  }

  /** La paire confirme la place offerte depuis la liste d'attente (PJA-55). */
  async confirm(token: string) {
    const reg = await this.changeable(token)
    if (isPayable(reg.event, reg.event.tournament.club))
      throw conflict('PAYMENT_REQUIRED', 'La place se confirme en réglant l’inscription')
    if (reg.status === 'CONFIRMED' && reg.offerExpiresAt) {
      await this.prisma.registration.update({
        where: { id: reg.id },
        data: { offerExpiresAt: null },
      })
      await this.registrations.log(reg.event.tournamentId, null, 'waitlist.offer_confirmed', {
        registrationId: reg.id,
      })
    }
    return this.managed(token)
  }

  private publicShare(x: Awaited<ReturnType<SharesService['balances']>>[number]) {
    return {
      id: x.id,
      player: `${x.player.firstName} ${x.player.lastName}`,
      rateLabel: x.rate?.label ?? null,
      priceCents: x.priceCents,
      remainingCents: x.remainingCents,
      payUrl: `${this.appUrl}/inscription/payer/${x.payToken}`,
    }
  }

  /** Page du lien de paiement d'un joueur : sa part, celle du partenaire, le délai. */
  async sharePage(payToken: string) {
    const share = await this.shareByToken(payToken)
    const reg = share.registration
    const club = reg.event.tournament.club
    const shares = await this.shares.balances(reg.id)
    const payable =
      isPayable(reg.event, club) &&
      reg.status === 'CONFIRMED' &&
      !!reg.offerExpiresAt &&
      shares.some((x) => x.remainingCents > 0)
    return {
      tournament: reg.event.tournament.name,
      code: reg.event.tournament.code,
      eventLabel: label(reg.event),
      status: reg.status,
      shareId: share.id,
      shares: shares.map(({ id, player, rate, priceCents, remainingCents }) => ({
        id,
        player: `${player.firstName} ${player.lastName}`,
        rateLabel: rate?.label ?? null,
        priceCents,
        remainingCents,
      })),
      feeCents: club.feePaidByPlayer ? loadEnv().PLATFORM_FEE_CENTS : 0,
      payBefore: reg.offerExpiresAt?.toISOString() ?? null,
      payable,
      cancelled: isCancelled(reg.event),
      postponed: postponedView(
        reg,
        shares.filter((x) => x.id === share.id),
      ),
      canChange: reg.status !== 'WITHDRAWN' && canEditEvents(reg.event.tournament.status),
    }
  }

  /** Paiement de sa part, ou des deux parts, depuis le lien du joueur. */
  async shareCheckout(payToken: string, both: boolean) {
    const share = await this.shareByToken(payToken)
    return this.payments.checkout(share.registration.manageToken ?? '', {
      shareIds: both ? undefined : [share.id],
      back: `${this.appUrl}/inscription/payer/${payToken}`,
      registrationId: share.registrationId,
    })
  }

  confirmCheckout(token: string, sessionId: string) {
    return this.payments.confirmSession(token, sessionId)
  }

  private async shareByToken(payToken: string) {
    const parsed = z.string().min(20).max(80).safeParse(payToken)
    const share = parsed.success
      ? await this.prisma.registrationShare.findUnique({
          where: { payToken: parsed.data },
          include: {
            registration: {
              include: { event: { include: { tournament: { include: { club: true } } } } },
            },
          },
        })
      : null
    if (!share)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Lien de paiement inconnu' })
    return share
  }

  private async byToken(token: string) {
    const parsed = z.string().min(20).max(64).safeParse(token)
    const reg = parsed.success
      ? await this.prisma.registration.findUnique({
          where: { manageToken: parsed.data },
          include: {
            event: { include: { tournament: { include: { club: true } } } },
            payments: { select: { status: true } },
            team: {
              include: { members: { include: { player: true }, orderBy: { position: 'asc' } } },
            },
          },
        })
      : null
    if (!reg)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Lien d’inscription inconnu' })
    return reg
  }

  private async changeable(token: string) {
    const reg = await this.byToken(token)
    if (reg.status === 'WITHDRAWN') throw conflict('WITHDRAWN', 'Inscription déjà désistée')
    if (!canEditEvents(reg.event.tournament.status))
      throw conflict('TOURNAMENT_LOCKED', 'Tableaux publiés : contacte le juge-arbitre')
    return reg
  }
}

const isCancelled = (e: Pick<Event, 'cancelledAt'> & { tournament: Pick<Tournament, 'status'> }) =>
  !!e.cancelledAt || e.tournament.status === 'CANCELLED'

/** Report à confirmer ou déjà confirmé par ces joueurs ; null si l'inscription n'est pas concernée. */
function postponedView(
  reg: { status: string; postponeAskedAt: Date | null; event: { tournament: Tournament } },
  shares: { postponeConfirmedAt: Date | null }[],
) {
  const t = reg.event.tournament
  if (!reg.postponeAskedAt || !t.postponedFrom || reg.status === 'WITHDRAWN') return null
  return {
    from: isoDay(t.postponedFrom),
    startsOn: isoDay(t.startsOn),
    endsOn: isoDay(t.endsOn),
    reason: t.postponeReason,
    confirmed: shares.every((s) => s.postponeConfirmedAt),
  }
}

/** Épreuve vue par les joueurs : places restantes, liste d'attente, ouverture. */
/** Une lettre changée, ajoutée ou oubliée (codes de quelques caractères). */
export function oneEditApart(a: string, b: string): boolean {
  if (a === b) return false
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

function eventView(
  t: Pick<Tournament, 'status'>,
  e: Event & {
    registrations: { status: string }[]
    rates: { label: string; kind: string; priceCents: number }[]
  },
) {
  const inMain = e.registrations.filter((r) =>
    (MAIN as readonly string[]).includes(r.status),
  ).length
  const solos = e.registrations.filter((r) => r.status === 'SOLO').length
  return {
    id: e.id,
    label: label(e),
    gender: e.gender,
    priceCents: e.priceCents,
    /** Tarifs réduits par joueur (le JA donne les tarifs « au choix » : pas affichés). */
    rates: e.rates
      .filter((r) => r.kind !== 'OTHER')
      .map((r) => ({ label: r.label, priceCents: r.priceCents })),
    maxTeams: e.maxTeams,
    freeSpots: Math.max(0, e.maxTeams - e.blockedSpots - inMain),
    waitlist: e.registrations.filter((r) => r.status === 'WAITLIST').length,
    /** Joueurs inscrits seuls qui attendent un partenaire. */
    solos,
    closesAt: e.registrationClosesAt?.toISOString() ?? null,
    cutAt: e.cutDoneAt ? null : (e.cutAt?.toISOString() ?? null),
    open: isOpen(t, e),
    cancelled: !!e.cancelledAt,
  }
}
