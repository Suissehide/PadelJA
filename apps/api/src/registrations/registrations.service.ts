import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  type CreateRegistrationInput,
  canEditEvents,
  type ManualStatus,
  type PlayerInput,
  pairWeight,
  wildcardNumbers,
} from '@padelja/shared'
import type { Prisma, RegistrationStatus } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const MAIN: RegistrationStatus[] = ['CONFIRMED', 'WILDCARD']
const ORDER: Record<RegistrationStatus, number> = {
  CONFIRMED: 0,
  WILDCARD: 1,
  QUALIFYING: 2,
  WAITLIST: 3,
  PENDING_VALIDATION: 4,
  WITHDRAWN: 5,
}
const withPlayers = {
  team: { include: { members: { include: { player: true }, orderBy: { position: 'asc' } } } },
} as const
type Loaded = Prisma.RegistrationGetPayload<{ include: typeof withPlayers }>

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
export class RegistrationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tournamentId: string, eventId: string) {
    const event = await this.event(tournamentId, eventId)
    const regs = await this.prisma.registration.findMany({
      where: { eventId },
      include: withPlayers,
    })
    const inMain = regs.filter((r) => MAIN.includes(r.status)).length
    regs.sort(
      (a, b) =>
        ORDER[a.status] - ORDER[b.status] ||
        (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0) ||
        (a.weight ?? Number.POSITIVE_INFINITY) - (b.weight ?? Number.POSITIVE_INFINITY),
    )
    return {
      eventId,
      maxTeams: event.maxTeams,
      blockedSpots: event.blockedSpots,
      freeSpots: Math.max(0, event.maxTeams - event.blockedSpots - inMain),
      registrations: regs.map((r) => ({
        id: r.id,
        status: r.status,
        weight: r.weight,
        wildcardNumber: r.wildcardNumber,
        waitlistRank: r.waitlistRank,
        source: r.source,
        players: r.team.members.map(({ player: p }) => ({
          id: p.id,
          licence: p.licence,
          firstName: p.firstName,
          lastName: p.lastName,
          sex: p.sex,
          birthYear: p.birthYear,
          ranking: p.ranking,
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
    const { clubId } = await this.editable(tournamentId)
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
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'registration.created', {
      registrationId: reg.id,
      status: input.status,
      players: players.map(playerName),
    })
    return this.list(tournamentId, eventId)
  }

  /** Corriger un joueur (même licence) ou changer de partenaire (autre licence) ; le poids est recalculé. */
  async setPlayer(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    position: 1 | 2,
    userId: string,
    input: PlayerInput,
  ) {
    const { clubId } = await this.editable(tournamentId)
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
    await this.editable(tournamentId)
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

  /** Désistement avant tableaux ; la première paire en attente prend la place si demandé. */
  async withdraw(
    tournamentId: string,
    eventId: string,
    registrationId: string,
    userId: string,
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
      data: { status: 'WITHDRAWN', waitlistRank: null, wildcardNumber: null, source: 'MANUAL' },
    })
    const next =
      promote && MAIN.includes(reg.status)
        ? await this.prisma.registration.findFirst({
            where: { eventId, status: 'WAITLIST' },
            orderBy: [{ waitlistRank: 'asc' }, { createdAt: 'asc' }],
          })
        : null
    if (next)
      await this.prisma.registration.update({
        where: { id: next.id },
        data: { status: 'CONFIRMED', waitlistRank: null },
      })
    await this.renumber(eventId)
    await this.log(tournamentId, userId, 'registration.withdrawn', {
      registrationId,
      from: reg.status,
      players: reg.team.members.map((m) => playerName(m.player)),
      promoted: next?.id ?? null,
    })
    return this.list(tournamentId, eventId)
  }

  // ---------- Contrôles et calculs ----------

  /** WC numérotées par poids, liste d'attente renumérotée 1, 2, 3… sans trou. */
  async renumber(eventId: string) {
    const regs = await this.prisma.registration.findMany({
      where: { eventId, status: { in: ['WILDCARD', 'WAITLIST'] } },
      orderBy: [{ waitlistRank: 'asc' }, { createdAt: 'asc' }],
    })
    const wc = wildcardNumbers(regs.filter((r) => r.status === 'WILDCARD'))
    const waitlist = regs.filter((r) => r.status === 'WAITLIST')
    await this.prisma.$transaction([
      ...[...wc].map(([id, n]) =>
        this.prisma.registration.update({ where: { id }, data: { wildcardNumber: n } }),
      ),
      ...waitlist.map((r, i) =>
        this.prisma.registration.update({ where: { id: r.id }, data: { waitlistRank: i + 1 } }),
      ),
    ])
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
      birthYear: p.birthYear,
      ranking: p.ranking,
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

  private async editable(id: string) {
    const t = await this.tournament(id)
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

  log(tournamentId: string, userId: string, action: string, details: Prisma.InputJsonValue) {
    return this.prisma.tournamentLog.create({ data: { tournamentId, userId, action, details } })
  }
}
