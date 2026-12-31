import { randomBytes } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common'
import { entryOrder, teamWeight } from '@padelja/fft-rules'
import {
  type AvailabilitySlots,
  type CreateRegistrationInput,
  canEditEvents,
  type ManualStatus,
  type PlayerInput,
  pairWeight,
  pickLocale,
  type REGISTRATION_TAGS,
  type SeedingInput,
  translate,
  translateLabel,
  wildcardNumbers,
} from '@padelja/shared'
import { loadEnv } from '../config/env'
import { Prisma, type RegistrationStatus } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { LiveGateway } from '../live/live.gateway'
import { MailService } from '../mail/mail.service'
import { type Notice, NotificationsService } from '../notifications/notifications.service'
import { shortWhen } from '../notifications/notifications.texts'
import { isPayable, payHours } from '../payments/payable'
import { PrismaService } from '../prisma/prisma.service'
import { decisionMail, eventLabel, waitlistMail } from '../public/registration.mails'
import { shareBalances } from './shares'
import { SharesService } from './shares.service'

const MAIN: RegistrationStatus[] = ['CONFIRMED', 'WILDCARD']
const ORDER: Record<RegistrationStatus, number> = {
  CONFIRMED: 0,
  WILDCARD: 0,
  QUALIFYING: 2,
  WAITLIST: 3,
  PENDING_VALIDATION: 4,
  SOLO: 5,
  WITHDRAWN: 6,
}
const withPlayers = {
  team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
} as const
type Loaded = Prisma.RegistrationGetPayload<{ include: typeof withPlayers }>

const OFFER_JOB = 'waitlist.expire'
const OFFER_REMINDER_JOB = 'waitlist.reminder'
const SPOT_TEXTS = {
  OFFER: ['notif.offer.title', 'notif.offer.body'],
  PAY: ['notif.offer.title', 'notif.pay.body'],
  PROMOTED: ['notif.promoted.title', 'notif.promoted.body'],
  EXPIRED: ['notif.expired.title', 'notif.expired.body'],
  OFFER_REMINDER: ['notif.offerReminder.title', 'notif.offerReminder.body'],
} as const
/** Tâche traitée par les paiements : rembourser ce qui a été réglé sur une inscription retirée. */
export const REFUND_JOB = 'payments.refund-registration'
const CUT_JOB = 'registrations.cut'

type CutCandidate = {
  id: string
  status: RegistrationStatus
  weight: number | null
  createdAt: Date
}

/**
 * Cut (PJA-103) : paires titulaires et en attente classées au poids (le plus petit d'abord, non classées
 * en dernier, puis par date d'inscription). Les premières prennent les places hors WC et places
 * bloquées, les autres passent en liste d'attente dans cet ordre.
 */
export function planCut(places: number, candidates: CutCandidate[]) {
  const sorted = candidates
    .filter((r) => r.status === 'CONFIRMED' || r.status === 'WAITLIST')
    .sort(
      (a, b) =>
        (a.weight ?? Number.POSITIVE_INFINITY) - (b.weight ?? Number.POSITIVE_INFINITY) ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    )
  const n = Math.max(0, places)
  return {
    retained: sorted.slice(0, n).map((r) => r.id),
    waitlist: sorted.slice(n).map((r) => r.id),
  }
}

const conflict = (code: string, message: string) => new ConflictException({ code, message })
const playerName = (p: {
  lastName: string
  firstName: string
  licence: string
  ranking: number | null
}) => `${p.lastName} ${p.firstName} (${p.licence}, ${p.ranking ?? 'NC'})`

/**
 * Paires d'une épreuve saisies à la main : ajout, joueur remplacé, statut (WC, attente…),
 * désistement avec promotion. Tout est journalisé dans le tournoi avec l'avant/après.
 */
@Injectable()
export class RegistrationsService implements OnModuleInit {
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly live: LiveGateway,
    private readonly mail: MailService,
    private readonly jobs: JobsService,
    private readonly shares: SharesService,
    private readonly notifications: NotificationsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle<{ registrationId: string }>(OFFER_JOB, (d) =>
      this.expireOffer(d.registrationId),
    )
    await this.jobs.handle<{ registrationId: string; expiresAt: string }>(OFFER_REMINDER_JOB, (d) =>
      this.remindOffer(d.registrationId, d.expiresAt),
    )
    // Toutes les minutes : les cuts arrivés à échéance (une date reportée ou effacée est donc respectée)
    await this.jobs.handle(CUT_JOB, () => this.runDueCuts(), { cron: '* * * * *' })
  }

  async list(tournamentId: string, eventId: string) {
    const event = await this.event(tournamentId, eventId)
    const regs = await this.prisma.registration.findMany({
      where: { eventId },
      include: {
        ...withPlayers,
        payments: { orderBy: { createdAt: 'asc' } },
        shares: { include: { rate: true } },
      },
    })
    const inMain = regs.filter((r) => MAIN.includes(r.status)).length
    regs.sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        (a.seed ?? 0) - (b.seed ?? 0) ||
        (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0) ||
        (a.weight ?? Number.POSITIVE_INFINITY) - (b.weight ?? Number.POSITIVE_INFINITY),
    )
    return {
      eventId,
      maxTeams: event.maxTeams,
      blockedSpots: event.blockedSpots,
      freeSpots: Math.max(0, event.maxTeams - event.blockedSpots - inMain),
      drawSeed: event.drawSeed,
      seededAt: event.seededAt?.toISOString() ?? null,
      registrations: regs.map((r) => ({
        id: r.id,
        status: r.status,
        weight: r.weight,
        wildcardNumber: r.wildcardNumber,
        waitlistRank: r.waitlistRank,
        seed: r.seed,
        source: r.source,
        teamId: r.teamId,
        forfeited: !!r.forfeitedAt,
        tags: r.tags as { color: (typeof REGISTRATION_TAGS)[number]; label: string }[],
        payments: r.payments
          .filter((x) => x.status !== 'FAILED')
          .map((x) => ({
            id: x.id,
            amountCents: x.amountCents,
            refundedCents: x.refundedCents,
            status: x.status,
          })),
        shares: (() => {
          const ordered = r.team.members
            .map((m) => r.shares.find((x) => x.playerId === m.playerId))
            .filter((x) => !!x)
          const paid = shareBalances(ordered, r.payments)
          return ordered.map((x, i) => ({
            id: x.id,
            playerId: x.playerId,
            rateId: x.rateId,
            rateLabel: x.rate?.label ?? null,
            rateManual: x.rateManual,
            priceCents: x.priceCents,
            paidCents: paid[i]?.paidCents ?? 0,
          }))
        })(),
        contactEmail: r.contactEmail,
        contactPhone: r.contactPhone,
        availability: r.availability,
        availabilitySlots: r.availabilitySlots as AvailabilitySlots,
        validationReasons: r.validationReasons,
        offerExpiresAt: r.offerExpiresAt?.toISOString() ?? null,
        players: r.team.members.map(({ player: p }) => ({
          id: p.id,
          licence: p.licence,
          firstName: p.firstName,
          lastName: p.lastName,
          sex: p.sex,
          birthYear: p.birthYear,
          ranking: p.ranking,
          email: p.email,
          phone: p.phone,
          hideName: p.hideName,
        })),
      })),
    }
  }

  async create(
    tournamentId: string,
    eventId: string,
    userId: string,
    input: CreateRegistrationInput,
  ) {
    const { clubId } = await this.editable(tournamentId, eventId)
    await this.event(tournamentId, eventId)
    const [a, b] = input.players
    if (a.licence === b.licence)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Les deux joueurs ont la même licence',
      })
    await this.assertNotRegistered(eventId, [a.licence, b.licence])
    if (MAIN.includes(input.status)) await this.assertRoom(tournamentId, eventId)
    const players = await Promise.all(input.players.map((p) => this.upsertPlayer(clubId, p)))
    const reg = await this.prisma.registration.create({
      data: {
        event: { connect: { id: eventId } },
        status: input.status,
        weight: pairWeight(players.map((p) => p.ranking)),
        waitlistRank: input.status === 'WAITLIST' ? 1e6 : null,
        team: {
          create: {
            members: { create: players.map((p, i) => ({ playerId: p.id, position: i + 1 })) },
          },
        },
      },
    })
    await this.shares.sync(reg.id)
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'registration.created', {
      registrationId: reg.id,
      status: input.status,
      players: players.map(playerName),
    })
    return this.list(tournamentId, eventId)
  }

  /** Corriger un joueur (même licence) ou changer de partenaire (autre licence) ; le poids est recalculé. */
  /**
   * Opposition à l'affichage public du nom (PJA-52) : possible à tout moment, même tournoi lancé,
   * et visible aussitôt sur la page publique et la TV.
   */
  async setHideName(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    position: 1 | 2,
    userId: string,
    hideName: boolean,
  ) {
    const reg = await this.registration(tournamentId, eventId, registrationId)
    const member = reg.team.members.find((m) => m.position === position)
    if (!member) throw conflict('INCOMPLETE_PAIR', 'Paire incomplète')
    await this.prisma.player.update({ where: { id: member.playerId }, data: { hideName } })
    await this.log(tournamentId, userId, 'player.hide_name', { registrationId, position, hideName })
    this.live.publish(tournamentId, 'schedule.changed')
    return this.list(tournamentId, eventId)
  }

  async setTags(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    tags: { color: (typeof REGISTRATION_TAGS)[number]; label: string }[],
  ) {
    await this.registration(tournamentId, eventId, registrationId)
    await this.prisma.registration.update({ where: { id: registrationId }, data: { tags } })
    return this.list(tournamentId, eventId)
  }

  /** Disponibilités structurées corrigées par le JAP (PJA-118). */
  async setAvailability(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    availabilitySlots: AvailabilitySlots,
  ) {
    await this.registration(tournamentId, eventId, registrationId)
    await this.prisma.registration.update({
      where: { id: registrationId },
      data: { availabilitySlots: availabilitySlots ?? Prisma.DbNull },
    })
    this.live.publish(tournamentId, 'schedule.changed')
    return this.list(tournamentId, eventId)
  }

  async setPlayer(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    position: 1 | 2,
    userId: string,
    input: PlayerInput,
  ) {
    const { clubId } = await this.editable(tournamentId, eventId)
    const reg = await this.registration(tournamentId, eventId, registrationId)
    const current = reg.team.members.find((m) => m.position === position)
    const other = reg.team.members.find((m) => m.position !== position)
    if (!current || !other) throw conflict('INCOMPLETE_PAIR', 'Paire incomplète')
    const changed = current.player.licence !== input.licence
    if (changed) {
      if (other.player.licence === input.licence)
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Ce joueur est déjà dans la paire',
        })
      await this.assertNotRegistered(eventId, [input.licence])
    }
    const player = await this.upsertPlayer(clubId, input)
    const data: Prisma.RegistrationUpdateInput = {
      weight: pairWeight([other.player.ranking, player.ranking]),
      source: 'MANUAL',
    }
    // Les matchs passés gardent l'ancienne équipe : un changement de partenaire crée une nouvelle paire
    if (changed)
      data.team = {
        create: {
          members: {
            create: [
              { playerId: other.playerId, position: other.position },
              { playerId: player.id, position },
            ],
          },
        },
      }
    await this.prisma.registration.update({ where: { id: registrationId }, data })
    await this.shares.sync(registrationId)
    await this.renumber(eventId)
    await this.log(tournamentId, userId, changed ? 'registration.partner' : 'registration.player', {
      registrationId,
      before: playerName(current.player),
      after: playerName(player),
    })
    return this.list(tournamentId, eventId)
  }

  async changeStatus(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    userId: string,
    status: ManualStatus,
  ) {
    await this.editable(tournamentId, eventId)
    const reg = await this.registration(tournamentId, eventId, registrationId)
    if (reg.status === status) return this.list(tournamentId, eventId)
    if (MAIN.includes(status) && !MAIN.includes(reg.status))
      await this.assertRoom(tournamentId, eventId)
    await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status,
        waitlistRank: status === 'WAITLIST' ? 1e6 : null,
        wildcardNumber: null,
        offerExpiresAt: null,
        // Décision du JAP : un réimport MOJA ne l'écrasera pas
        source: 'MANUAL',
      },
    })
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'registration.status', {
      registrationId,
      from: reg.status,
      to: status,
    })
    return this.list(tournamentId, eventId)
  }

  /**
   * Décision du JAP sur une inscription « à valider » (PJA-54) : acceptée, elle entre au tableau
   * s'il reste une place, sinon en liste d'attente ; refusée, elle est retirée. Le capitaine est
   * prévenu par e-mail avec le message du JAP ; la décision est journalisée avec ses motifs.
   */
  async decide(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    userId: string,
    input: { accept: boolean; message: string },
  ) {
    await this.editable(tournamentId, eventId)
    const reg = await this.registration(tournamentId, eventId, registrationId)
    if (reg.status !== 'PENDING_VALIDATION')
      throw conflict('NOT_PENDING', 'Cette inscription n’est pas à valider')
    const { freeSpots } = await this.list(tournamentId, eventId)
    const status: RegistrationStatus = !input.accept
      ? 'WITHDRAWN'
      : freeSpots > 0
        ? 'CONFIRMED'
        : 'WAITLIST'
    await this.prisma.registration.update({
      where: { id: registrationId },
      data: { status, waitlistRank: status === 'WAITLIST' ? 1e6 : null },
    })
    await this.renumber(eventId)
    const saved = await this.prisma.registration.findUniqueOrThrow({
      where: { id: registrationId },
      include: { event: { include: { tournament: true } } },
    })
    await this.log(
      tournamentId,
      userId,
      input.accept ? 'registration.validated' : 'registration.refused',
      {
        registrationId,
        reasons: reg.validationReasons,
        message: input.message,
        to: status,
      },
    )
    if (reg.contactEmail)
      await this.mail
        .send(
          decisionMail(
            reg.contactEmail,
            {
              tournament: saved.event.tournament.name,
              event: `${saved.event.category}`,
              players: reg.team.members.map((m) => `${m.player.firstName} ${m.player.lastName}`),
              status,
              waitlistRank: saved.waitlistRank,
              message: input.message,
            },
            pickLocale(reg.locale),
          ),
        )
        .catch(() => undefined)
    return this.list(tournamentId, eventId)
  }

  /**
   * Remplit les places libres avec la liste d'attente (PJA-55). Une paire inscrite en ligne reçoit
   * une offre à confirmer dans le délai de l'épreuve ; sans réponse, la tâche d'expiration la retire
   * et passe à la suivante. Une paire sans contact (saisie par le JAP) est promue directement.
   * Verrou par épreuve : deux désistements simultanés ne donnent pas deux fois la même place.
   */
  async promote(eventId: string): Promise<string[]> {
    const promoted = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))`
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        include: { tournament: { include: { club: true } } },
      })
      // Épreuve payante : la place offerte se confirme en payant (PJA-56)
      const payable = isPayable(event, event.tournament.club)
      const hours = payable ? payHours(event) : event.offerHours
      const inMain = await tx.registration.count({ where: { eventId, status: { in: MAIN } } })
      const free = event.maxTeams - event.blockedSpots - inMain
      if (free <= 0) return []
      const next = await tx.registration.findMany({
        where: { eventId, status: 'WAITLIST' },
        orderBy: [{ waitlistRank: 'asc' }, { createdAt: 'asc' }],
        take: free,
      })
      return Promise.all(
        next.map((r) =>
          tx.registration.update({
            where: { id: r.id },
            data: {
              status: 'CONFIRMED',
              waitlistRank: null,
              offerExpiresAt:
                r.contactEmail && r.manageToken && hours > 0
                  ? new Date(Date.now() + hours * 3_600_000)
                  : null,
            },
            include: { event: { include: { tournament: { include: { club: true } } } } },
          }),
        ),
      )
    })
    for (const r of promoted) {
      if (r.offerExpiresAt) {
        const expiresAt = r.offerExpiresAt.toISOString()
        await this.jobs.send(
          OFFER_JOB,
          { registrationId: r.id },
          { startAfter: r.offerExpiresAt, key: `${r.id}:${expiresAt}` },
        )
        // Relance à mi-délai, sans effet si la paire a répondu entre-temps
        await this.jobs.send(
          OFFER_REMINDER_JOB,
          { registrationId: r.id, expiresAt },
          {
            startAfter: new Date((Date.now() + r.offerExpiresAt.getTime()) / 2),
            key: `${r.id}:${expiresAt}`,
          },
        )
      }
      await this.log(r.event.tournamentId, null, 'waitlist.promoted', {
        registrationId: r.id,
        offerExpiresAt: r.offerExpiresAt?.toISOString() ?? null,
      })
      const kind = !r.offerExpiresAt
        ? 'PROMOTED'
        : isPayable(r.event, r.event.tournament.club)
          ? 'PAY'
          : 'OFFER'
      this.notifications.background(() => this.announceSpot(r, kind))
    }
    return promoted.map((r) => r.id)
  }

  /** Offre toujours en attente à mi-délai : relance de la paire, ou du seul joueur qui n'a pas payé. */
  async remindOffer(registrationId: string, expiresAt: string) {
    const r = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { event: { include: { tournament: { include: { club: true } } } } },
    })
    if (r?.status !== 'CONFIRMED' || r.offerExpiresAt?.toISOString() !== expiresAt) return
    const paid = isPayable(r.event, r.event.tournament.club)
      ? (await this.shares.balances(r.id))
          .filter((x) => x.remainingCents === 0)
          .map((x) => x.playerId)
      : []
    await this.announceSpot(r, 'OFFER_REMINDER', paid)
  }

  /**
   * Annonce une place de la liste d'attente aux deux joueurs. Celui qui a inscrit la paire la confirme par
   * son lien de gestion ; son partenaire voit l'inscription, et paie sa part, par le sien.
   */
  private async announceSpot(
    r: Prisma.RegistrationGetPayload<{ include: { event: { include: { tournament: true } } } }>,
    kind: 'OFFER' | 'PAY' | 'PROMOTED' | 'EXPIRED' | 'OFFER_REMINDER',
    /** Joueurs qui ont déjà payé leur part : rien à leur rappeler. */
    paid: string[] = [],
  ) {
    const { tournament } = r.event
    const label = eventLabel(r.event)
    const page = `${this.appUrl}/t/${tournament.code}`
    const link: (p?: Parameters<Notice['text']>[1]) => string = (p) =>
      p?.contact && r.manageToken
        ? `${this.appUrl}/inscription/gerer/${r.manageToken}`
        : p?.payToken
          ? `${this.appUrl}/inscription/payer/${p.payToken}`
          : page
    const asPartner = (p?: { contact: boolean }) => kind === 'OFFER' && !p?.contact
    await this.notifications.notify({
      tournamentId: tournament.id,
      teamId: r.teamId,
      type: 'SPOT',
      kind,
      key: `spot:${kind}:${r.id}:${r.offerExpiresAt?.toISOString() ?? Date.now()}`,
      text: (l, person) => {
        if (person?.playerId && paid.includes(person.playerId)) return null
        const [title, body] = asPartner(person)
          ? (['notif.offer.title', 'notif.offer.partner'] as const)
          : SPOT_TEXTS[kind]
        return {
          title: translate(l, title),
          body: translate(l, body, {
            event: translateLabel(l, label),
            when: r.offerExpiresAt ? shortWhen(l, r.offerExpiresAt) : '',
          }),
          url: kind === 'EXPIRED' ? page : link(person),
          tag: `offer:${r.id}`,
        }
      },
      // L'e-mail détaillé existant ; le partenaire d'une offre gratuite n'a rien à confirmer
      mail: (to, l, person) =>
        kind === 'OFFER_REMINDER' || asPartner(person)
          ? null
          : waitlistMail(
              to,
              {
                tournament: tournament.name,
                event: label,
                kind,
                expiresAt: r.offerExpiresAt,
                url: kind === 'EXPIRED' ? null : link(person),
              },
              l,
            ),
    })
  }

  /** Aperçu du cut (PJA-103) : paires retenues et en attente si on le lançait maintenant. */
  async cutPreview(tournamentId: string, eventId: string) {
    const event = await this.event(tournamentId, eventId)
    const regs = await this.prisma.registration.findMany({ where: { eventId } })
    const wildcards = regs.filter((r) => r.status === 'WILDCARD').length
    return {
      cutAt: event.cutAt?.toISOString() ?? null,
      cutDoneAt: event.cutDoneAt?.toISOString() ?? null,
      ...planCut(event.maxTeams - event.blockedSpots - wildcards, regs),
    }
  }

  async runDueCuts() {
    const due = await this.prisma.event.findMany({
      where: { cutAt: { lte: new Date() }, cutDoneAt: null },
      select: { id: true },
    })
    for (const e of due) await this.cut(e.id, null)
  }

  /**
   * Exécute le cut : statuts et rangs d'attente mis à jour d'un bloc, journalisés, e-mails aux paires
   * dont la place change ou se confirme. Lancé par la tâche planifiée ou par le JAP.
   */
  async cut(eventId: string, userId: string | null) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))`
      const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } })
      const regs = await tx.registration.findMany({ where: { eventId } })
      const wildcards = regs.filter((r) => r.status === 'WILDCARD').length
      const plan = planCut(event.maxTeams - event.blockedSpots - wildcards, regs)
      const before = new Map(regs.map((r) => [r.id, r.status]))
      for (const id of plan.retained)
        await tx.registration.update({
          where: { id },
          data: { status: 'CONFIRMED', waitlistRank: null },
        })
      for (const [i, id] of plan.waitlist.entries())
        await tx.registration.update({
          where: { id },
          data: { status: 'WAITLIST', waitlistRank: i + 1, offerExpiresAt: null },
        })
      await tx.event.update({ where: { id: eventId }, data: { cutDoneAt: new Date() } })
      return { event, plan, before }
    })
    const { event, plan, before } = result
    await this.log(event.tournamentId, userId, 'event.cut', {
      eventId,
      retained: plan.retained.length,
      waitlist: plan.waitlist.length,
      demoted: plan.waitlist.filter((id) => before.get(id) === 'CONFIRMED').length,
    })
    const regs = await this.prisma.registration.findMany({
      where: { id: { in: [...plan.retained, ...plan.waitlist] }, contactEmail: { not: null } },
      include: { event: { include: { tournament: true } } },
    })
    for (const r of regs)
      await this.mail
        .send(
          waitlistMail(
            r.contactEmail as string,
            {
              tournament: r.event.tournament.name,
              event: eventLabel(r.event),
              kind: r.status === 'CONFIRMED' ? 'CUT_IN' : 'CUT_OUT',
              expiresAt: null,
              url: r.manageToken ? `${this.appUrl}/inscription/gerer/${r.manageToken}` : null,
            },
            pickLocale(r.locale),
          ),
        )
        .catch(() => undefined)
    return this.cutPreview(event.tournamentId, eventId)
  }

  /**
   * Le JA forme une paire avec deux joueurs inscrits seuls. La paire prend une place s'il en reste
   * (sinon la liste d'attente) ; épreuve payante : place tenue jusqu'au paiement des deux parts, et
   * chacun reçoit le lien de sa part. Les parts et paiements du second joueur suivent.
   */
  async pairSolos(tournamentId: string, eventId: string, ids: [string, string], userId: string) {
    await this.editable(tournamentId, eventId)
    const [a, b] = await Promise.all(ids.map((id) => this.registration(tournamentId, eventId, id)))
    if (!a || !b || a.id === b.id || a.status !== 'SOLO' || b.status !== 'SOLO')
      throw conflict('NOT_SOLO', 'Choisis deux joueurs inscrits seuls dans cette épreuve')
    const pa = a.team.members[0]
    const pb = b.team.members[0]
    if (!pa || !pb) throw conflict('NOT_SOLO', 'Inscription seule incomplète')
    const status = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))`
      const event = await tx.event.findUniqueOrThrow({ where: { id: eventId } })
      const inMain = await tx.registration.count({ where: { eventId, status: { in: MAIN } } })
      const next: RegistrationStatus =
        inMain >= event.maxTeams - event.blockedSpots ? 'WAITLIST' : 'CONFIRMED'
      await tx.teamMember.create({
        data: { teamId: a.teamId, playerId: pb.playerId, position: 2 },
      })
      await tx.registrationShare.updateMany({
        where: { registrationId: b.id },
        data: { registrationId: a.id },
      })
      await tx.payment.updateMany({
        where: { registrationId: b.id },
        data: { registrationId: a.id },
      })
      await tx.registration.delete({ where: { id: b.id } })
      await tx.team.delete({ where: { id: b.teamId } })
      await tx.registration.update({
        where: { id: a.id },
        data: {
          status: next,
          waitlistRank: next === 'WAITLIST' ? 1e6 : null,
          weight: pairWeight([pa.player.ranking, pb.player.ranking]),
          contactEmail: a.contactEmail ?? b.contactEmail,
          contactPhone: a.contactPhone ?? b.contactPhone,
          availability: [a.availability, b.availability].filter(Boolean).join(' · ') || null,
        },
      })
      return next
    })
    await this.shares.sync(a.id)
    await this.renumber(eventId)
    const event = await this.prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      include: { tournament: { include: { club: true } } },
    })
    if (status === 'CONFIRMED' && isPayable(event, event.tournament.club))
      await this.hold(a.id, new Date(Date.now() + payHours(event) * 3_600_000))
    await this.log(tournamentId, userId, 'registration.paired', {
      registrationId: a.id,
      status,
      players: [playerName(pa.player), playerName(pb.player)],
    })
    await this.shares.notify(a.id, 'PAIRED')
    return this.list(tournamentId, eventId)
  }

  /** Place tenue jusqu'à une date (paiement ou confirmation) ; la tâche d'expiration la libère sinon. */
  async hold(registrationId: string, until: Date) {
    await this.prisma.registration.update({
      where: { id: registrationId },
      data: { offerExpiresAt: until },
    })
    await this.jobs.send(
      OFFER_JOB,
      { registrationId },
      { startAfter: until, key: `${registrationId}:${until.toISOString()}` },
    )
  }

  /** Offre non confirmée dans le délai : la paire est retirée, la suivante reçoit la place. */
  async expireOffer(registrationId: string) {
    const r = await this.prisma.registration.findUnique({
      where: { id: registrationId },
      include: { event: { include: { tournament: true } } },
    })
    if (r?.status !== 'CONFIRMED' || !r.offerExpiresAt || r.offerExpiresAt > new Date()) return
    // Une part réglée, l'autre non : une seule relance, le joueur qui a payé peut régler le reste
    const shares = await this.shares.balances(r.id)
    const someonePaid = shares.some((x) => x.paidCents > 0)
    if (someonePaid && !shares.some((x) => x.remindedAt)) {
      const until = new Date(Date.now() + payHours(r.event) * 3_600_000)
      await this.prisma.registrationShare.updateMany({
        where: { registrationId: r.id },
        data: { remindedAt: new Date() },
      })
      await this.hold(r.id, until)
      await this.shares.notify(r.id, 'REMINDER', (x) => x.remainingCents === 0)
      await this.log(r.event.tournamentId, null, 'payment.partner_reminder', {
        registrationId: r.id,
        until: until.toISOString(),
      })
      return
    }
    if (!canEditEvents(r.event.tournament.status)) {
      // Tableaux déjà publiés : la paire garde sa place, le JAP tranche
      await this.prisma.registration.update({
        where: { id: r.id },
        data: { offerExpiresAt: null },
      })
      return
    }
    await this.prisma.registration.update({
      where: { id: r.id },
      data: { status: 'WITHDRAWN', offerExpiresAt: null },
    })
    await this.log(r.event.tournamentId, null, 'waitlist.offer_expired', { registrationId: r.id })
    // Une part avait été réglée : elle est remboursée (paiements, file à part)
    if (someonePaid) await this.jobs.send(REFUND_JOB, { registrationId: r.id })
    this.notifications.background(() => this.announceSpot(r, 'EXPIRED'))
    await this.promote(r.eventId)
    await this.renumber(r.eventId)
  }

  /** Désistement avant tableaux ; la première paire en attente prend la place si demandé. */
  async withdraw(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    /** null : désistement par la paire elle-même, depuis son lien de gestion. */
    userId: string | null,
    promote: boolean,
  ) {
    const t = await this.tournament(tournamentId)
    if (!canEditEvents(t.status))
      throw conflict(
        'TOURNAMENT_LOCKED',
        'Tableaux publiés : déclare un forfait depuis le match (bientôt)',
      )
    const reg = await this.registration(tournamentId, eventId, registrationId)
    if (reg.status === 'WITHDRAWN') return this.list(tournamentId, eventId)
    await this.prisma.registration.update({
      where: { id: registrationId },
      data: {
        status: 'WITHDRAWN',
        waitlistRank: null,
        wildcardNumber: null,
        offerExpiresAt: null,
        source: 'MANUAL',
      },
    })
    const promoted = promote && MAIN.includes(reg.status) ? await this.promote(eventId) : []
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'registration.withdrawn', {
      registrationId,
      from: reg.status,
      players: reg.team.members.map((m) => playerName(m.player)),
      promoted: promoted[0] ?? null,
    })
    return this.list(tournamentId, eventId)
  }

  // ---------- Poids, ordre d'entrée, têtes de série ----------

  /**
   * Poids FFT de toutes les paires (NC au rang indiqué, joueuses converties en épreuve Messieurs),
   * puis ordre d'entrée 1 à N du tableau final, égalités tirées au sort avec une graine enregistrée.
   */
  async seed(tournamentId: string, eventId: string, userId: string, input: SeedingInput) {
    await this.editable(tournamentId, eventId)
    const event = await this.event(tournamentId, eventId)
    const nc = { men: input.ncRankMen, women: input.ncRankWomen }
    const seed = input.seed ?? randomBytes(6).toString('hex')
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { notIn: ['WITHDRAWN', 'SOLO'] } },
      include: withPlayers,
    })
    const weighted = regs.map((r) => ({
      id: r.id,
      status: r.status,
      weight: teamWeight(
        r.team.members.map((m) => m.player),
        event.gender,
        nc,
      ),
    }))
    const order = entryOrder(
      weighted.filter((r) => MAIN.includes(r.status)),
      seed,
    )
    const rank = new Map(order.map((r, i) => [r.id, i + 1]))
    await this.prisma.$transaction([
      ...weighted.map((r) =>
        this.prisma.registration.update({
          where: { id: r.id },
          data: { weight: r.weight, seed: rank.get(r.id) ?? null },
        }),
      ),
      this.prisma.event.update({
        where: { id: eventId },
        data: { drawSeed: seed, seededAt: new Date() },
      }),
    ])
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'seeding', {
      eventId,
      seed,
      ncRanks: nc,
      order: order.map((r) => ({ registrationId: r.id, weight: r.weight })),
    })
    return this.list(tournamentId, eventId)
  }

  /** Échange manuel de deux rangs d'entrée, avec motif, journalisé. */
  async swapSeeds(
    tournamentId: string,
    eventId: string,
    userId: string,
    a: string,
    b: string,
    reason: string,
  ) {
    await this.editable(tournamentId, eventId)
    const [ra, rb] = await Promise.all([
      this.registration(tournamentId, eventId, a),
      this.registration(tournamentId, eventId, b),
    ])
    if (ra.seed === null || rb.seed === null)
      throw conflict('NOT_SEEDED', 'Calcule d’abord l’ordre d’entrée de l’épreuve')
    await this.prisma.$transaction([
      this.prisma.registration.update({ where: { id: a }, data: { seed: rb.seed } }),
      this.prisma.registration.update({ where: { id: b }, data: { seed: ra.seed } }),
    ])
    await this.log(tournamentId, userId, 'seeding.swap', {
      eventId,
      reason,
      a: { registrationId: a, from: ra.seed, to: rb.seed },
      b: { registrationId: b, from: rb.seed, to: ra.seed },
    })
    return this.list(tournamentId, eventId)
  }

  // ---------- Contrôles et calculs ----------

  /**
   * WC numérotées par poids, liste d'attente renumérotée 1, 2, 3… sans trou ; prévient les joueurs qui
   * suivent l'épreuve si une place y est libre.
   */
  async renumber(eventId: string) {
    const [event, regs] = await Promise.all([
      this.prisma.event.findUniqueOrThrow({ where: { id: eventId } }),
      this.prisma.registration.findMany({
        where: { eventId, status: { in: ['WILDCARD', 'WAITLIST'] } },
        orderBy: [{ waitlistRank: 'asc' }, { createdAt: 'asc' }],
      }),
    ])
    const wc = wildcardNumbers(regs.filter((r) => r.status === 'WILDCARD'))
    const waitlist = regs.filter((r) => r.status === 'WAITLIST')
    // Règle du JAP : par poids de paire (la plus forte d'abord, non classées en dernier) ou par date
    if (event.waitlistOrder === 'WEIGHT')
      waitlist.sort(
        (a, b) =>
          (a.weight ?? Number.POSITIVE_INFINITY) - (b.weight ?? Number.POSITIVE_INFINITY) ||
          a.createdAt.getTime() - b.createdAt.getTime(),
      )
    await this.prisma.$transaction([
      ...[...wc].map(([id, n]) =>
        this.prisma.registration.update({ where: { id }, data: { wildcardNumber: n } }),
      ),
      ...waitlist.map((r, i) =>
        this.prisma.registration.update({ where: { id: r.id }, data: { waitlistRank: i + 1 } }),
      ),
    ])
    // Dernière étape de tout changement des paires : l'épreuve est peut-être repassée sous son plafond
    this.notifications.background(() => this.notifications.spotFreed(eventId))
  }

  private async assertRoom(tournamentId: string, eventId: string) {
    const { freeSpots } = await this.list(tournamentId, eventId)
    if (freeSpots <= 0)
      throw conflict(
        'EVENT_FULL',
        'Épreuve complète : mets la paire en liste d’attente ou libère une place bloquée',
      )
  }

  private async assertNotRegistered(eventId: string, licences: string[]) {
    const taken = await this.prisma.registration.findFirst({
      where: {
        eventId,
        status: { not: 'WITHDRAWN' },
        team: { members: { some: { player: { licence: { in: licences } } } } },
      },
    })
    if (taken)
      throw conflict('ALREADY_REGISTERED', 'Un de ces joueurs est déjà inscrit dans l’épreuve')
  }

  upsertPlayer(clubId: string, p: PlayerInput) {
    const fields = {
      firstName: p.firstName,
      lastName: p.lastName.toUpperCase(),
      sex: p.sex,
      ranking: p.ranking,
      // Une donnée absente (saisie à la main) n'efface pas celle déjà connue : l'année de naissance
      // de MOJA masque le nom des moins de 15 ans
      ...(p.birthYear && { birthYear: p.birthYear }),
      ...(p.email && { email: p.email }),
      ...(p.phone && { phone: p.phone }),
    }
    return this.prisma.player.upsert({
      where: { clubId_licence: { clubId, licence: p.licence } },
      update: fields,
      create: { clubId, licence: p.licence, ...fields },
    })
  }

  private async tournament(id: string) {
    const t = await this.prisma.tournament.findUnique({ where: { id } })
    if (!t) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    return t
  }

  private async editable(id: string, eventId: string) {
    const t = await this.tournament(id)
    if (await this.prisma.event.count({ where: { id: eventId, cancelledAt: { not: null } } }))
      throw conflict('EVENT_CANCELLED', 'Épreuve annulée : elle ne reçoit plus d’inscription')
    if (!canEditEvents(t.status))
      throw conflict('TOURNAMENT_LOCKED', 'Tableaux publiés : les paires ne se modifient plus ici')
    return t
  }

  private async event(tournamentId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({ where: { id: eventId, tournamentId } })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    return event
  }

  private async registration(tournamentId: string, eventId: string, id: string): Promise<Loaded> {
    const reg = await this.prisma.registration.findFirst({
      where: { id, eventId, event: { tournamentId } },
      include: withPlayers,
    })
    if (!reg) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Inscription introuvable' })
    return reg
  }

  log(tournamentId: string, userId: string | null, action: string, details: Prisma.InputJsonValue) {
    return this.prisma.tournamentLog.create({ data: { tournamentId, userId, action, details } })
  }
}
