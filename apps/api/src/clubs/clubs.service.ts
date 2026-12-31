import { randomBytes } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common'
import {
  type AcceptInvitationInput,
  type CreateClubInput,
  type CreateCourtInput,
  type CreateInvitationInput,
  checkTeamChange,
  DPA_VERSION,
  fits,
  type MapItem,
  mapItemSchema,
  overlaps,
  type SaveClubMap,
  type TvConfig,
  tvConfigSchema,
  type UpdateClubInput,
  type UpdateCourtInput,
} from '@padelja/shared'
import type { AuthUser } from '../auth/auth.types'
import { loadEnv } from '../config/env'
import type { Club, ClubRole, Invitation } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { LiveGateway } from '../live/live.gateway'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { hashToken, INVITATION_TTL_MS, toClubDto, toInvitationDto } from './club-dto'
import { clubRolesOf } from './club-roles'
import { invitationMail, refereeInvitationMail } from './clubs.mails'
import { HostedClubsService } from './hosted-clubs.service'

const COURT = {
  id: true,
  name: true,
  position: true,
  indoor: true,
  lighting: true,
  isCentral: true,
  active: true,
  mapX: true,
  mapY: true,
  mapVertical: true,
  closedUntil: true,
  closedReason: true,
} as const

const isoDay = (d: Date) => d.toISOString().slice(0, 10)
/** Date du jour (UTC, comme les colonnes DATE) à minuit. */
const today = () => new Date(`${isoDay(new Date())}T00:00:00Z`)

type CourtRow = { closedUntil: Date | null } & Record<string, unknown>
const toCourt = <T extends CourtRow>(c: T) => ({
  ...c,
  closedUntil: c.closedUntil ? isoDay(c.closedUntil) : null,
})

/** Marque d'un club sur ses pages publiques (PJA-99) : Club Pro seulement. */
export const brandOf = (
  c: Pick<Club, 'id' | 'name' | 'color' | 'logoUrl' | 'pro' | 'hidePoweredBy'>,
) =>
  c.pro
    ? {
        clubId: c.id,
        clubName: c.name,
        color: c.color,
        logoUrl: c.logoUrl,
        poweredBy: !c.hidePoweredBy,
      }
    : null

/** Invitation à reprendre un club provisoire (PJA-134), et non à rejoindre un club. */
const isHandover = (
  club: Pick<Club, 'provisional'>,
  i: Pick<Invitation, 'role' | 'tournamentId'>,
) => club.provisional && i.role === 'ADMIN' && !i.tournamentId

const notFound = (what: string) => new NotFoundException({ code: 'NOT_FOUND', message: what })

@Injectable()
export class ClubsService implements OnModuleInit {
  private readonly env = loadEnv()

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly live: LiveGateway,
    private readonly jobs: JobsService,
    private readonly hosted: HostedClubsService,
  ) {}

  async onModuleInit() {
    // Chaque nuit, les pistes fermées jusqu'à hier rouvrent
    await this.jobs.handle('courts.reopen', async () => void (await this.reopenDue()), {
      cron: '5 0 * * *',
    })
  }

  /** Clubs de l'utilisateur et ses rôles dans chacun : alimente le sélecteur de club. */
  async mine(userId: string) {
    const rows = await this.prisma.membership.findMany({
      where: { userId },
      include: { club: { include: { mainOf: { include: { sites: true } } } } },
      orderBy: { club: { name: 'asc' } },
    })
    const byClub = new Map<string, ReturnType<typeof toClubDto> & { roles: ClubRole[] }>()
    const add = (club: Parameters<typeof toClubDto>[0], role: ClubRole) => {
      const entry = byClub.get(club.id) ?? { ...toClubDto(club), roles: [] }
      if (!entry.roles.includes(role)) entry.roles.push(role)
      byClub.set(club.id, entry)
    }
    for (const { club, role } of rows) {
      add(club, role)
      // Réseau (PJA-77) : les rôles du club principal valent sur chaque site
      for (const site of club.mainOf?.sites ?? []) add(site, role)
    }
    return [...byClub.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  /** Le créateur devient admin et JAP du club ; l'acceptation du contrat est horodatée. */
  async create(user: AuthUser, { dpaAccepted: _, ...input }: CreateClubInput) {
    const club = await this.prisma.club.create({
      data: {
        ...input,
        dpaVersion: DPA_VERSION,
        dpaAcceptedAt: new Date(),
        dpaAcceptedById: user.id,
        memberships: {
          create: [
            { userId: user.id, role: 'ADMIN' },
            { userId: user.id, role: 'JAP' },
          ],
        },
      },
    })
    await this.hosted.announce(club)
    return { ...toClubDto(club), roles: ['ADMIN', 'JAP'] as ClubRole[] }
  }

  async get(clubId: string) {
    const club = await this.prisma.club.findUnique({ where: { id: clubId } })
    if (!club) throw notFound('Club introuvable')
    return toClubDto(club)
  }

  async update(clubId: string, user: AuthUser, input: UpdateClubInput) {
    if (!(await clubRolesOf(this.prisma, user.id, clubId)).includes('ADMIN')) {
      const { provisional } = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
      const allowed = Object.keys(input).every((k) => ['name', 'city', 'address'].includes(k))
      if (!provisional || !allowed)
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Seul l’administrateur du club règle son identité',
        })
    }
    const brand = input.subdomain || input.customDomain || input.hidePoweredBy
    if (brand && !(await this.prisma.club.findUnique({ where: { id: clubId } }))?.pro)
      throw new ForbiddenException({
        code: 'CLUB_PRO_REQUIRED',
        message: 'Marque blanche réservée au Club Pro',
      })
    try {
      return toClubDto(await this.prisma.club.update({ where: { id: clubId }, data: input }))
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException({
          code: 'DOMAIN_TAKEN',
          message: 'Sous-domaine ou domaine déjà pris',
        })
      throw e
    }
  }

  async importTemplates(clubId: string) {
    const club = await this.prisma.club.findUnique({ where: { id: clubId } })
    if (!club) throw notFound('Club introuvable')
    return club.importTemplates
  }

  async saveImportTemplates(clubId: string, templates: unknown[]) {
    await this.prisma.club.update({
      where: { id: clubId },
      data: { importTemplates: templates as never },
    })
    return templates
  }

  players(clubId: string) {
    return this.prisma.player.findMany({
      // Les joueurs anonymisés par la purge RGPD (licence « anon-… ») sortent du carnet
      where: { clubId, NOT: { licence: { startsWith: 'anon-' } } },
      select: {
        licence: true,
        lastName: true,
        firstName: true,
        sex: true,
        birthYear: true,
        ranking: true,
        email: true,
        phone: true,
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    })
  }

  /** Club servi par un hôte (PJA-99) : domaine du club, ou sous-domaine <x>.<domaine Padel JA>. */
  async brandByHost(host: string) {
    const h = host.toLowerCase().replace(/:\d+$/, '')
    const root = new URL(loadEnv().APP_URL).hostname.replace(/^app\./, '')
    const sub = h.endsWith(`.${root}`) ? h.slice(0, -root.length - 1) : null
    const club =
      (await this.prisma.club.findFirst({ where: { pro: true, customDomain: h } })) ??
      (sub ? await this.prisma.club.findFirst({ where: { pro: true, subdomain: sub } }) : null)
    const brand = club && brandOf(club)
    if (!brand) throw notFound('Aucun club pour cette adresse')
    return brand
  }

  // ---------- Pistes ----------

  async courts(clubId: string) {
    const rows = await this.prisma.court.findMany({
      where: { clubId },
      select: COURT,
      orderBy: { position: 'asc' },
    })
    return rows.map(toCourt)
  }

  /** Rouvre les pistes dont la date de fin de fermeture est passée. */
  async reopenDue() {
    const { count } = await this.prisma.court.updateMany({
      where: { active: false, closedUntil: { lt: today() } },
      data: { active: true, closedUntil: null, closedReason: null },
    })
    return count
  }

  /** Tournois à venir (pas à la corbeille) avec des matchs pas encore joués placés sur la piste. */
  async courtImpact(clubId: string, courtId: string, until?: string) {
    await this.courtOf(clubId, courtId)
    const matches = await this.prisma.match.findMany({
      where: {
        courtId,
        status: { notIn: ['FINISHED', 'WALKOVER', 'NOT_PLAYED'] },
        stage: {
          event: {
            tournament: {
              clubId,
              deletedAt: null,
              endsOn: { gte: today() },
              ...(until ? { startsOn: { lte: new Date(`${until}T00:00:00Z`) } } : {}),
            },
          },
        },
      },
      select: {
        stage: {
          select: {
            event: { select: { tournament: { select: { id: true, name: true, startsOn: true } } } },
          },
        },
      },
    })
    const byTournament = new Map<
      string,
      { id: string; name: string; startsOn: string; matches: number }
    >()
    for (const m of matches) {
      const t = m.stage.event.tournament
      const row = byTournament.get(t.id) ?? {
        id: t.id,
        name: t.name,
        startsOn: isoDay(t.startsOn),
        matches: 0,
      }
      row.matches += 1
      byTournament.set(t.id, row)
    }
    return {
      tournaments: [...byTournament.values()].sort((a, b) => a.startsOn.localeCompare(b.startsOn)),
    }
  }

  /** Résumé des outils du club : de quoi dire sur chaque carte où on en est. */
  async tools(clubId: string) {
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      select: { pro: true, tvConfig: true, organizationId: true },
    })
    if (!club) throw notFound('Club introuvable')
    const [leagues, running, circuits, animations, lastAnimation, players, sites] =
      await Promise.all([
        this.prisma.league.count({ where: { clubId } }),
        this.prisma.league.count({ where: { clubId, closedAt: null } }),
        this.prisma.circuit.count({ where: { clubId } }),
        this.prisma.animation.count({ where: { clubId } }),
        this.prisma.animation.findFirst({
          where: { clubId },
          orderBy: { date: 'desc' },
          select: { date: true },
        }),
        this.prisma.player.count({ where: { clubId } }),
        club.organizationId
          ? this.prisma.club.count({ where: { organizationId: club.organizationId } })
          : Promise.resolve(1),
      ])
    const tv = tvConfigSchema.safeParse(club.tvConfig).data
    return {
      leagues: { running, total: leagues },
      circuits,
      animations: { total: animations, lastOn: lastAnimation ? isoDay(lastAnimation.date) : null },
      players,
      tv: { pro: club.pro, channels: club.pro ? (tv?.channels.length ?? 0) : 0 },
      sites: Math.max(sites, 1),
    }
  }

  /** Plan du club : les pistes (placées ou non) et les éléments posés. */
  async map(clubId: string) {
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      select: { mapItems: true, mapCols: true, mapRows: true },
    })
    if (!club) throw notFound('Club introuvable')
    const items = mapItemSchema.array().safeParse(club.mapItems).data ?? []
    return { cols: club.mapCols, rows: club.mapRows, courts: await this.courts(clubId), items }
  }

  /** Enregistre tout le plan d'un coup (et la taille de la grille) : chaque pièce dans la grille, aucune sur une autre. */
  async saveMap(clubId: string, input: SaveClubMap) {
    const courts = await this.courts(clubId)
    const own = new Set(courts.map((c) => c.id))
    if (input.courts.some((c) => !own.has(c.id))) throw notFound('Piste introuvable')
    const stored = await this.prisma.club.findUniqueOrThrow({
      where: { id: clubId },
      select: { mapCols: true, mapRows: true },
    })
    const size = { cols: input.cols ?? stored.mapCols, rows: input.rows ?? stored.mapRows }
    // Une piste absente de l'envoi garde sa place : elle doit tenir aussi dans la grille
    const sent = new Set(input.courts.map((c) => c.id))
    const kept = courts.filter((c) => !sent.has(c.id))
    const pieces = [
      ...[...input.courts, ...kept].flatMap((c) =>
        c.mapX === null || c.mapY === null
          ? []
          : [{ key: c.id, x: c.mapX, y: c.mapY, vertical: c.mapVertical }],
      ),
      ...input.items.map((i: MapItem) => ({ ...i, key: i.kind })),
    ]
    const bad = pieces.find((p) => !fits(p, size) || overlaps(p, pieces).length)
    if (bad)
      throw new BadRequestException({
        code: 'MAP_OVERLAP',
        message: 'Une pièce du plan sort de la grille ou en chevauche une autre',
      })
    await this.prisma.$transaction([
      ...input.courts.map((c) =>
        this.prisma.court.update({
          where: { id: c.id },
          data: { mapX: c.mapX, mapY: c.mapY, mapVertical: c.mapVertical },
        }),
      ),
      this.prisma.club.update({
        where: { id: clubId },
        data: { mapItems: input.items, mapCols: size.cols, mapRows: size.rows },
      }),
    ])
    return this.map(clubId)
  }

  async createCourt(clubId: string, input: CreateCourtInput) {
    const position = input.position ?? (await this.prisma.court.count({ where: { clubId } }))
    try {
      return toCourt(
        await this.prisma.court.create({
          data: { ...this.courtData(input), name: input.name, position, clubId },
          select: COURT,
        }),
      )
    } catch (e) {
      throw this.duplicateCourt(e)
    }
  }

  async updateCourt(clubId: string, courtId: string, input: UpdateCourtInput) {
    const court = await this.courtOf(clubId, courtId)
    const x = input.mapX === undefined ? court.mapX : input.mapX
    const y = input.mapY === undefined ? court.mapY : input.mapY
    if (x !== null && y !== null && (input.mapX != null || input.mapY != null)) {
      const club = await this.prisma.club.findUniqueOrThrow({
        where: { id: clubId },
        select: { mapCols: true, mapRows: true },
      })
      const piece = { key: courtId, x, y, vertical: input.mapVertical ?? court.mapVertical }
      if (!fits(piece, { cols: club.mapCols, rows: club.mapRows }))
        throw new BadRequestException({
          code: 'MAP_OVERLAP',
          message: 'La piste sort de la grille du plan',
        })
    }
    // Rouvrir efface la fermeture ; fermer garde la date et le motif donnés (rien = jusqu'à nouvel ordre)
    const data = this.courtData(input)
    if (input.active === true) Object.assign(data, { closedUntil: null, closedReason: null })
    if (input.active === false) {
      data.closedUntil ??= null
      data.closedReason = input.closedReason?.trim() || null
    }
    try {
      return toCourt(
        await this.prisma.court.update({ where: { id: courtId }, data, select: COURT }),
      )
    } catch (e) {
      throw this.duplicateCourt(e)
    }
  }

  /** Une piste qui a déjà servi (matchs) est désactivée plutôt que supprimée. */
  async deleteCourt(clubId: string, courtId: string) {
    await this.courtOf(clubId, courtId)
    const used = await this.prisma.match.count({ where: { courtId } })
    if (used) await this.prisma.court.update({ where: { id: courtId }, data: { active: false } })
    else await this.prisma.court.delete({ where: { id: courtId } })
  }

  /** Champs d'une piste pour Prisma : la date de fin de fermeture passe en Date. */
  private courtData(input: UpdateCourtInput) {
    const { closedUntil, ...rest } = input
    return {
      ...rest,
      ...(closedUntil === undefined
        ? {}
        : { closedUntil: closedUntil ? new Date(`${closedUntil}T00:00:00Z`) : null }),
    } as Omit<UpdateCourtInput, 'closedUntil'> & { closedUntil?: Date | null }
  }

  private async courtOf(clubId: string, courtId: string) {
    const court = await this.prisma.court.findFirst({ where: { id: courtId, clubId } })
    if (!court) throw notFound('Piste introuvable')
    return court
  }

  private duplicateCourt(e: unknown) {
    if ((e as { code?: string }).code === 'P2002')
      return new ConflictException({ code: 'DUPLICATE', message: 'Une piste porte déjà ce nom' })
    return e
  }

  // ---------- Membres ----------

  async members(clubId: string) {
    const rows = await this.prisma.membership.findMany({
      where: { clubId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: [{ role: 'asc' }, { user: { name: 'asc' } }],
    })
    return rows.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
    }))
  }

  /**
   * Change les rôles d'un membre (vide = il quitte le club), selon les règles partagées de
   * « Équipe et rôles » : l'admin gère tout, le JAP les adjoints, personne ne se donne de rôle,
   * le club garde un administrateur. Renvoie l'équipe à jour.
   */
  async setMemberRoles(clubId: string, actor: AuthUser, userId: string, roles: ClubRole[]) {
    const actorRoles = await clubRolesOf(this.prisma, actor.id, clubId)
    const after = [...new Set(roles)]
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.membership.findMany({
        where: { clubId, userId },
        select: { role: true },
      })
      if (!rows.length) throw notFound('Membre introuvable')
      const before = rows.map((r) => r.role)
      const adminCount = await tx.membership.count({ where: { clubId, role: 'ADMIN' } })
      const refusal = checkTeamChange({
        actorRoles,
        self: actor.id === userId,
        before,
        after,
        adminCount,
      })
      if (refusal)
        throw refusal.code === 'LAST_ADMIN'
          ? new BadRequestException(refusal)
          : new ForbiddenException(refusal)
      // Club provisoire : sans son dernier JAP, plus personne ne le tient
      if (before.includes('JAP') && !after.includes('JAP') && !adminCount) {
        const others = await tx.membership.count({
          where: { clubId, role: 'JAP', userId: { not: userId } },
        })
        if (!others && (await this.hosted.abandon(tx, clubId))) return
      }
      const removed = before.filter((r) => !after.includes(r))
      const added = after.filter((r) => !before.includes(r))
      if (removed.length)
        await tx.membership.deleteMany({ where: { clubId, userId, role: { in: removed } } })
      if (added.length)
        await tx.membership.createMany({ data: added.map((role) => ({ clubId, userId, role })) })
    })
    return this.members(clubId)
  }

  /** Retire un seul rôle (ancienne route, mêmes règles). */
  async removeMember(clubId: string, actor: AuthUser, userId: string, role: ClubRole) {
    const rows = await this.prisma.membership.findMany({ where: { clubId, userId } })
    if (!rows.some((r) => r.role === role)) throw notFound('Membre introuvable')
    await this.setMemberRoles(
      clubId,
      actor,
      userId,
      rows.map((r) => r.role).filter((r) => r !== role),
    )
  }

  // ---------- Invitations ----------

  async invitations(clubId: string) {
    const rows = await this.prisma.invitation.findMany({
      where: { clubId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map(toInvitationDto)
  }

  /** L'admin invite tous les rôles ; un JAP n'invite que ses adjoints. */
  async invite(clubId: string, inviter: AuthUser, input: CreateInvitationInput) {
    await this.assertCanInvite(clubId, inviter.id, input.role)
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    const token = randomBytes(32).toString('base64url')
    const invitation = await this.prisma.invitation.create({
      data: {
        clubId,
        email: input.email,
        role: input.role,
        tokenHash: hashToken(token),
        invitedById: inviter.id,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      },
    })
    const url = `${this.env.APP_URL}/invitation?token=${token}`
    await this.mail.send(invitationMail(input.email, club.name, input.role, url))
    return toInvitationDto(invitation)
  }

  async revoke(clubId: string, revoker: AuthUser, invitationId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: invitationId, clubId },
    })
    if (!invitation) throw notFound('Invitation introuvable')
    // Reprise d'un club provisoire : le JA qui l'a proposée peut la retirer
    const { provisional } = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (!provisional) await this.assertCanInvite(clubId, revoker.id, invitation.role)
    await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { revokedAt: new Date() },
    })
  }

  /** Le lien ne vaut que pour l'adresse invitée, une fois, avant expiration. */
  private async openInvitation(user: AuthUser, token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { club: true },
    })
    if (!invitation || invitation.revokedAt || invitation.acceptedAt)
      throw notFound('Invitation introuvable ou déjà utilisée')
    if (invitation.expiresAt < new Date())
      throw new BadRequestException({ code: 'INVITATION_EXPIRED', message: 'Invitation expirée' })
    if (invitation.email !== user.email.toLowerCase())
      throw new ForbiddenException({
        code: 'WRONG_ACCOUNT',
        message: `Cette invitation est pour ${invitation.email} : connecte-toi avec cette adresse`,
      })
    return invitation
  }

  async previewInvitation(user: AuthUser, token: string) {
    const { club, ...invitation } = await this.openInvitation(user, token)
    const handover = isHandover(club, invitation)
    return {
      clubName: club.name,
      city: club.city,
      handover,
      ...(handover
        ? await this.hosted.offer(user, club.id)
        : { tournaments: 0, clubs: [] as { id: string; name: string; city: string | null }[] }),
    }
  }

  async accept(user: AuthUser, { token, handover }: AcceptInvitationInput) {
    const invitation = await this.openInvitation(user, token)
    if (isHandover(invitation.club, invitation)) {
      if (!handover)
        throw new BadRequestException({
          code: 'DPA_REQUIRED',
          message: 'Le contrat de sous-traitance doit être accepté',
        })
      return toClubDto(await this.hosted.takeOver(user, invitation, handover.clubId ?? null))
    }
    const { clubId, role, tournamentId } = invitation
    if (tournamentId) {
      // Adjoint d'un tournoi : accès à ce tournoi seulement, pas au club
      await this.prisma.$transaction([
        this.prisma.tournamentReferee.upsert({
          where: { tournamentId_userId: { tournamentId, userId: user.id } },
          update: {},
          create: { tournamentId, userId: user.id, role: 'ASSISTANT' },
        }),
        this.prisma.invitation.update({
          where: { id: invitation.id },
          data: { acceptedAt: new Date() },
        }),
        this.prisma.tournamentLog.create({
          data: { tournamentId, userId: user.id, action: 'referee.joined' },
        }),
      ])
      return toClubDto(invitation.club)
    }
    await this.prisma.$transaction([
      this.prisma.membership.upsert({
        where: { userId_clubId_role: { userId: user.id, clubId, role } },
        update: {},
        create: { userId: user.id, clubId, role },
      }),
      this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      }),
    ])
    return toClubDto(invitation.club)
  }

  /** Arbitres du tournoi et invitations d'adjoints en attente. */
  async referees(tournamentId: string) {
    const [refs, invitations] = await Promise.all([
      this.prisma.tournamentReferee.findMany({
        where: { tournamentId },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.invitation.findMany({
        where: { tournamentId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      }),
    ])
    return {
      referees: refs.map((r) => ({
        userId: r.userId,
        name: r.user.name || r.user.email,
        email: r.user.email,
        role: r.role,
      })),
      invitations: invitations.map((i) => ({
        id: i.id,
        email: i.email,
        expiresAt: i.expiresAt.toISOString(),
      })),
    }
  }

  /** Le JAP invite un adjoint par e-mail : lien magique, accès à ce tournoi seulement. */
  async inviteReferee(tournamentId: string, inviter: AuthUser, email: string) {
    const t = await this.prisma.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      include: { club: { select: { name: true } } },
    })
    const token = randomBytes(32).toString('base64url')
    await this.prisma.invitation.create({
      data: {
        clubId: t.clubId,
        tournamentId,
        email,
        role: 'ASSISTANT',
        tokenHash: hashToken(token),
        invitedById: inviter.id,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      },
    })
    await this.prisma.tournamentLog.create({
      data: { tournamentId, userId: inviter.id, action: 'referee.invited', details: { email } },
    })
    const url = `${this.env.APP_URL}/invitation?token=${token}`
    await this.mail.send(refereeInvitationMail(email, t.name, t.club.name, url))
    return this.referees(tournamentId)
  }

  async revokeRefereeInvitation(tournamentId: string, invitationId: string) {
    await this.prisma.invitation.updateMany({
      where: { id: invitationId, tournamentId, acceptedAt: null },
      data: { revokedAt: new Date() },
    })
    return this.referees(tournamentId)
  }

  /** Retrait d'un adjoint, effet immédiat : ses requêtes sont refusées et il quitte le canal temps réel. */
  async removeReferee(tournamentId: string, remover: AuthUser, userId: string) {
    const { count } = await this.prisma.tournamentReferee.deleteMany({
      where: { tournamentId, userId, role: 'ASSISTANT' },
    })
    if (!count) throw notFound('Adjoint introuvable')
    await this.prisma.tournamentLog.create({
      data: { tournamentId, userId: remover.id, action: 'referee.removed', details: { userId } },
    })
    await this.live.kick(tournamentId, userId)
    return this.referees(tournamentId)
  }

  private async assertCanInvite(clubId: string, userId: string, role: ClubRole) {
    const roles = await clubRolesOf(this.prisma, userId, clubId)
    if (roles.includes('ADMIN') || (roles.includes('JAP') && role === 'ASSISTANT')) return
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Seul l’administrateur du club peut inviter un JAP ou un administrateur',
    })
  }

  /** Mode TV Club Pro (PJA-71) : canaux et sponsors du club. */
  async tv(clubId: string) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    const parsed = tvConfigSchema.safeParse(club.tvConfig)
    return { pro: club.pro, config: parsed.success ? parsed.data : { channels: [], sponsors: [] } }
  }

  async setTv(clubId: string, config: TvConfig) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (!club.pro)
      throw new ForbiddenException({
        code: 'PRO_REQUIRED',
        message: 'Réservé à l’abonnement Club Pro',
      })
    if (new Set(config.channels.map((c) => c.id)).size !== config.channels.length)
      throw new ConflictException({
        code: 'DUPLICATE',
        message: 'Deux canaux ont le même identifiant',
      })
    await this.prisma.club.update({ where: { id: clubId }, data: { tvConfig: config } })
    return { pro: true, config }
  }
}
