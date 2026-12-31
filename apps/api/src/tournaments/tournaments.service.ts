import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { allowedFormats, currentRulesVersion, isCategory, sportingYearOf } from '@padelja/fft-rules'
import {
  type CreateTournamentInput,
  canEditEvents,
  canEditTournament,
  canTransition,
  type DuplicateTournamentInput,
  type EventInput,
  generateTournamentCode,
  STATUS_LABEL,
  type Tournament as TournamentDto,
  type TournamentStatus,
  type UpdateEventInput,
  type UpdateTournamentInput,
} from '@padelja/shared'
import { isOnline } from '../common/online'
import { syncFormats } from '../draws/match-formats'
import { ResultsService } from '../draws/results.service'
import type { Event, Prisma, Tournament } from '../generated/prisma/client'
import { NotificationsService } from '../notifications/notifications.service'
import { PrismaService } from '../prisma/prisma.service'
import { SharesService } from '../registrations/shares.service'

const isoDay = (d: Date) => d.toISOString().slice(0, 10)
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

export function toTournamentDto(t: Tournament): TournamentDto {
  return {
    id: t.id,
    code: t.code,
    clubId: t.clubId,
    name: t.name,
    homologationNumber: t.homologationNumber,
    startsOn: isoDay(t.startsOn),
    endsOn: isoDay(t.endsOn),
    status: t.status,
    source: t.source,
    rulesVersion: t.rulesVersion,
    dayStartsAt: t.dayStartsAt,
    dayEndsAt: t.dayEndsAt,
    postponedFrom: t.postponedFrom ? isoDay(t.postponedFrom) : null,
  }
}

const toEventDto = (e: Event) => ({
  id: e.id,
  tournamentId: e.tournamentId,
  category: e.category,
  gender: e.gender,
  ageGroup: e.ageGroup as EventInput['ageGroup'],
  matchFormat: e.matchFormat as EventInput['matchFormat'],
  drawFormat: e.drawFormat,
  maxTeams: e.maxTeams,
  blockedSpots: e.blockedSpots,
  priceCents: e.priceCents,
  registrationClosesAt: e.registrationClosesAt?.toISOString() ?? null,
  minPairWeight: e.minPairWeight,
  waitlistOrder: e.waitlistOrder as 'DATE' | 'WEIGHT',
  offerHours: e.offerHours,
  cutAt: e.cutAt?.toISOString() ?? null,
  cutDoneAt: e.cutDoneAt?.toISOString() ?? null,
  cancelledAt: e.cancelledAt?.toISOString() ?? null,
})

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
const locked = (message: string) => new ConflictException({ code: 'TOURNAMENT_LOCKED', message })

@Injectable()
export class TournamentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shares: SharesService,
    private readonly results: ResultsService,
    private readonly notifications: NotificationsService,
  ) {}

  async get(id: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { id },
      include: { events: { orderBy: { createdAt: 'asc' } }, courts: { select: { id: true } } },
    })
    if (!t) throw notFound()
    return {
      ...toTournamentDto(t),
      events: t.events.map(toEventDto),
      courtIds: t.courts.map((c) => c.id),
    }
  }

  /** Tournois où l'utilisateur arbitre, les prochains d'abord. */
  async mine(userId: string) {
    const rows = await this.prisma.tournament.findMany({
      where: { referees: { some: { userId } }, status: { not: 'ARCHIVED' }, deletedAt: null },
      orderBy: { startsOn: 'asc' },
    })
    return rows.map(toTournamentDto)
  }

  async ofClub(clubId: string) {
    const rows = await this.prisma.tournament.findMany({
      where: { clubId, deletedAt: null },
      orderBy: { startsOn: 'desc' },
    })
    return rows.map(toTournamentDto)
  }

  /** Création : le créateur devient JAP principal ; les règles FFT de la saison sont figées. */
  async create(clubId: string, userId: string, input: CreateTournamentInput) {
    const rulesVersion = currentRulesVersion()
    for (const e of input.events) this.assertEvent(e, rulesVersion)
    await this.assertCourts(clubId, input.courtIds)
    const seasonId = await this.seasonFor(input.startsOn, rulesVersion)
    const t = await this.withUniqueCode((code) =>
      this.prisma.tournament.create({
        data: {
          code,
          clubId,
          name: input.name,
          homologationNumber: input.homologationNumber ?? null,
          ...(input.origin && {
            source: input.origin.source,
            sourceUrl: input.origin.sourceUrl,
            fetchedAt: new Date(),
          }),
          startsOn: day(input.startsOn),
          endsOn: day(input.endsOn),
          dayStartsAt: input.dayStartsAt,
          dayEndsAt: input.dayEndsAt,
          rulesVersion,
          courts: { connect: input.courtIds.map((id) => ({ id })) },
          events: { create: input.events.map((e) => ({ ...e, seasonId })) },
          referees: { create: { userId, role: 'JAP' } },
          logs: { create: { userId, action: 'created', details: { events: input.events.length } } },
        },
      }),
    )
    return this.get(t.id)
  }

  async update(id: string, userId: string, input: UpdateTournamentInput) {
    const t = await this.load(id)
    if (!canEditTournament(t.status)) throw locked('Tournoi terminé : il ne se modifie plus')
    const { courtIds, startsOn, endsOn, ...rest } = input
    if (courtIds) await this.assertCourts(t.clubId, courtIds)
    const start = startsOn ?? isoDay(t.startsOn)
    const end = endsOn ?? isoDay(t.endsOn)
    if (start > end)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La fin précède le début',
      })
    await this.prisma.tournament.update({
      where: { id },
      data: {
        ...rest,
        ...(startsOn && { startsOn: day(startsOn) }),
        ...(endsOn && { endsOn: day(endsOn) }),
        ...(courtIds && { courts: { set: courtIds.map((c) => ({ id: c })) } }),
        logs: { create: { userId, action: 'updated', details: { fields: Object.keys(input) } } },
      },
    })
    return this.get(id)
  }

  /** Changement de statut : seulement les transitions prévues, toujours journalisées. */
  async changeStatus(id: string, userId: string, to: TournamentStatus) {
    const t = await this.load(id)
    if (!canTransition(t.status, to))
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Impossible de passer de « ${STATUS_LABEL[t.status]} » à « ${STATUS_LABEL[to]} »`,
      })
    if (
      to === 'REGISTRATION_OPEN' &&
      !(await this.prisma.event.count({ where: { tournamentId: id } }))
    )
      throw locked('Ajoute au moins une épreuve avant d’ouvrir les inscriptions')
    await this.prisma.tournament.update({
      where: { id },
      data: {
        status: to,
        ...(to === 'ARCHIVED' && { archivedAt: new Date() }),
        logs: { create: { userId, action: 'status', details: { from: t.status, to } } },
      },
    })
    if (to === 'FINISHED') this.results.finished(id)
    return this.get(id)
  }

  // ---------- Épreuves ----------

  async addEvent(id: string, userId: string, input: EventInput) {
    const t = await this.editableForEvents(id)
    this.assertEvent(input, t.rulesVersion)
    const seasonId = await this.seasonFor(isoDay(t.startsOn), t.rulesVersion)
    const event = await this.prisma.event.create({ data: { ...input, tournamentId: id, seasonId } })
    await this.log(id, userId, 'event.created', { eventId: event.id, category: input.category })
    return toEventDto(event)
  }

  /** Champs de l’épreuve (formule comprise). */
  async updateEvent(id: string, eventId: string, userId: string, input: UpdateEventInput) {
    const t = await this.editableForEvents(id)
    const event = await this.eventOf(id, eventId)
    this.assertEvent({ ...toEventDto(event), ...input }, t.rulesVersion)
    const updated = await this.prisma.event.update({
      where: { id: eventId },
      // Nouvelle date de cut : il sera exécuté (à nouveau) à cette date
      data: { ...input, ...(input.cutAt !== undefined ? { cutDoneAt: null } : {}) },
    })
    await this.log(id, userId, 'event.updated', { eventId, fields: Object.keys(input) })
    // Format ou catégorie changés : le minimum FFT de chaque tour est recalculé (PJA-137)
    if (updated.matchFormat !== event.matchFormat || updated.category !== event.category)
      await this.prisma.$transaction((tx) => syncFormats(tx, eventId))
    // Plafond relevé ou place débloquée : les joueurs qui suivent l'épreuve sont prévenus
    this.notifications.background(() => this.notifications.spotFreed(eventId))
    // Nouveau prix par joueur : les parts pas encore réglées suivent
    if (input.priceCents !== undefined && input.priceCents !== event.priceCents)
      await this.shares.syncEvent(eventId)
    return toEventDto(updated)
  }

  async deleteEvent(id: string, eventId: string, userId: string) {
    await this.editableForEvents(id)
    await this.eventOf(id, eventId)
    if (await this.prisma.registration.count({ where: { eventId } }))
      throw locked('Des paires sont inscrites : retire-les avant de supprimer l’épreuve')
    await this.prisma.event.delete({ where: { id: eventId } })
    await this.log(id, userId, 'event.deleted', { eventId })
  }

  // ---------- Duplication et journal ----------

  /** Même format : épreuves, pistes et horaires repris, dates décalées, aucune paire importée. */
  async duplicate(id: string, userId: string, input: DuplicateTournamentInput) {
    const source = await this.prisma.tournament.findUnique({
      where: { id },
      include: { events: true, courts: { select: { id: true } } },
    })
    if (!source) throw notFound()
    const shift = day(input.startsOn).getTime() - source.startsOn.getTime()
    const rulesVersion = currentRulesVersion()
    const seasonId = await this.seasonFor(input.startsOn, rulesVersion)
    const copy = await this.withUniqueCode((code) =>
      this.prisma.tournament.create({
        data: {
          code,
          clubId: source.clubId,
          name: input.name ?? source.name,
          startsOn: day(input.startsOn),
          endsOn: new Date(source.endsOn.getTime() + shift),
          dayStartsAt: source.dayStartsAt,
          dayEndsAt: source.dayEndsAt,
          fftMinFormats: source.fftMinFormats,
          fftNewBalls: source.fftNewBalls,
          rulesVersion,
          courts: { connect: source.courts },
          events: {
            create: source.events.map((e) => ({
              seasonId,
              category: e.category,
              gender: e.gender,
              ageGroup: e.ageGroup,
              matchFormat: e.matchFormat,
              drawFormat: e.drawFormat,
              maxTeams: e.maxTeams,
              blockedSpots: e.blockedSpots,
              priceCents: e.priceCents,
              startsAt: e.startsAt && new Date(e.startsAt.getTime() + shift),
            })),
          },
          referees: { create: { userId, role: 'JAP' } },
          logs: { create: { userId, action: 'duplicated', details: { from: source.code } } },
        },
      }),
    )
    await this.log(id, userId, 'duplicated.to', { code: copy.code })
    return this.get(copy.id)
  }

  /** Journal du tournoi : réglages et arbitres, plus chaque lancement, score et forfait (qui, quoi, quand). */
  async logs(id: string) {
    const [rows, events] = await Promise.all([
      this.prisma.tournamentLog.findMany({
        where: { tournamentId: id },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.matchEvent.findMany({
        where: { match: { stage: { event: { tournamentId: id } } } },
        include: {
          user: { select: { name: true, email: true } },
          match: { select: { round: true, stage: { select: { name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ])
    const who = (u: { name: string; email: string } | null) => (u ? u.name || u.email : null)
    return [
      ...rows.map((l) => ({
        id: l.id,
        action: l.action,
        details: l.details ?? null,
        userName: who(l.user),
        createdAt: l.createdAt,
      })),
      ...events.map((e) => ({
        id: e.id,
        action: `match.${e.type}`,
        details: { match: `${e.match.stage.name} · T${e.match.round}` },
        userName: who(e.user),
        createdAt: e.createdAt,
      })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 200)
      .map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))
  }

  async getPublic(code: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      include: { club: { select: { name: true } } },
    })
    if (!isOnline(t))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    return {
      code: t.code,
      name: t.name,
      startsOn: isoDay(t.startsOn),
      endsOn: isoDay(t.endsOn),
      status: t.status,
      postponedFrom: t.postponedFrom ? isoDay(t.postponedFrom) : null,
      clubName: t.club.name,
    }
  }

  // ---------- Contrôles ----------

  private async load(id: string) {
    const t = await this.prisma.tournament.findUnique({ where: { id } })
    if (!t) throw notFound()
    return t
  }

  private async editableForEvents(id: string) {
    const t = await this.load(id)
    if (!canEditEvents(t.status))
      throw locked('Tableaux publiés : les épreuves ne se modifient plus')
    return t
  }

  private async eventOf(tournamentId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({ where: { id: eventId, tournamentId } })
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    return event
  }

  /** Catégorie et format valides pour les règles figées du tournoi (jeunes : point décisif). */
  private assertEvent(
    e: Pick<EventInput, 'category' | 'ageGroup' | 'matchFormat'>,
    rulesVersion: string,
  ) {
    const invalid = (message: string) =>
      new BadRequestException({ code: 'VALIDATION_ERROR', message })
    if (!isCategory(e.category, rulesVersion))
      throw invalid(`Catégorie ${e.category} inconnue pour la saison ${rulesVersion}`)
    if (!allowedFormats(e.ageGroup, rulesVersion).includes(e.matchFormat))
      throw invalid(
        `Format ${e.matchFormat} interdit en ${e.ageGroup} (point décisif obligatoire chez les jeunes)`,
      )
  }

  private async assertCourts(clubId: string, courtIds: string[]) {
    if (!courtIds.length) return
    const n = await this.prisma.court.count({ where: { clubId, id: { in: courtIds } } })
    if (n !== new Set(courtIds).size)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Piste inconnue pour ce club',
      })
  }

  /** Saison FFT de la date (année sportive du 1er septembre au 31 août), créée au besoin. */
  private async seasonFor(isoStart: string, rulesVersion: string) {
    const y = sportingYearOf(day(isoStart))
    const season = await this.prisma.season.upsert({
      where: { label: `${y - 1}-${y}` },
      update: {},
      create: {
        label: `${y - 1}-${y}`,
        rulesVersion,
        startsOn: day(`${y - 1}-09-01`),
        endsOn: day(`${y}-08-31`),
      },
    })
    return season.id
  }

  private async withUniqueCode<T>(create: (code: string) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await create(generateTournamentCode())
      } catch (e) {
        // Code déjà pris (1 chance sur ~10^9) : on retire
        if ((e as { code?: string }).code !== 'P2002' || attempt >= 4) throw e
      }
    }
  }

  private log(
    tournamentId: string,
    userId: string,
    action: string,
    details: Prisma.InputJsonValue,
  ) {
    return this.prisma.tournamentLog.create({ data: { tournamentId, userId, action, details } })
  }
}
