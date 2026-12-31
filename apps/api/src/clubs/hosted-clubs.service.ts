import { randomBytes } from 'node:crypto'
import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common'
import {
  type CreateHostedClubInput,
  clubImportTemplatesSchema,
  DPA_VERSION,
  HOSTED_CLUB_TERMS_VERSION,
} from '@padelja/shared'
import type { AuthUser } from '../auth/auth.types'
import { loadEnv } from '../config/env'
import type { Club, ClubRole, Invitation, Prisma } from '../generated/prisma/client'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { hashToken, INVITATION_TTL_MS, toClubDto, toInvitationDto } from './club-dto'
import { clubArrivedMail, clubTakenOverMail, handoverMail } from './clubs.mails'

type Tx = Prisma.TransactionClient

/** « Padel-Club de l'Océan » et « PADEL CLUB DE L OCEAN » sont le même club. */
export const clubKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/**
 * JA sans club (PJA-134) : un club « provisoire », tenu par le JA (rôle JAP, sans administrateur), porte ses
 * tournois quand le vrai club n'est pas sur Padel JA. Le jour où le club arrive, il reprend le tout par un lien
 * envoyé par le JA : il garde ce club à son nom, ou verse les tournois dans le club qu'il a déjà créé.
 */
@Injectable()
export class HostedClubsService {
  private readonly env = loadEnv()
  private readonly logger = new Logger(HostedClubsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Sans rôle ADMIN : ni paiement en ligne, ni abonnement, ni marque au nom d'un club qui n'a rien signé. */
  async create(user: AuthUser, { termsAccepted: _, courts, ...input }: CreateHostedClubInput) {
    const club = await this.prisma.club.create({
      data: {
        ...input,
        provisional: true,
        dpaVersion: HOSTED_CLUB_TERMS_VERSION,
        dpaAcceptedAt: new Date(),
        dpaAcceptedById: user.id,
        memberships: { create: { userId: user.id, role: 'JAP' } },
        courts: {
          create: Array.from({ length: courts }, (_c, i) => ({
            name: `Piste ${i + 1}`,
            position: i,
          })),
        },
      },
    })
    return { ...toClubDto(club), roles: ['JAP'] as ClubRole[] }
  }

  /** Envoie au club le lien de reprise ; une nouvelle proposition remplace la précédente. */
  async propose(clubId: string, user: AuthUser, email: string) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (!club.provisional)
      throw new BadRequestException({
        code: 'NOT_PROVISIONAL',
        message: 'Ce club est déjà sur Padel JA',
      })
    const token = randomBytes(32).toString('base64url')
    const [, invitation] = await this.prisma.$transaction([
      this.prisma.invitation.updateMany({
        where: { clubId, role: 'ADMIN', tournamentId: null, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.invitation.create({
        data: {
          clubId,
          email,
          role: 'ADMIN',
          tokenHash: hashToken(token),
          invitedById: user.id,
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        },
      }),
    ])
    const tournaments = await this.prisma.tournament.count({ where: { clubId, deletedAt: null } })
    const url = `${this.env.APP_URL}/invitation?token=${token}`
    await this.mail.send(handoverMail(email, club.name, user.name || user.email, tournaments, url))
    return toInvitationDto(invitation)
  }

  /** Ce que l'invité reprendrait, et les clubs où il peut le ranger. */
  async offer(user: AuthUser, clubId: string) {
    const [tournaments, clubs] = await Promise.all([
      this.prisma.tournament.count({ where: { clubId, deletedAt: null } }),
      this.prisma.club.findMany({
        where: {
          provisional: false,
          id: { not: clubId },
          memberships: { some: { userId: user.id, role: 'ADMIN' } },
        },
        select: { id: true, name: true, city: true },
        orderBy: { name: 'asc' },
      }),
    ])
    return { tournaments, clubs }
  }

  /** Le club accepte : il devient administrateur du club provisoire, ou en verse le contenu dans le sien. */
  async takeOver(
    user: AuthUser,
    invitation: Pick<Invitation, 'id'> & { club: Club },
    targetId: string | null,
  ) {
    const source = invitation.club
    const referees = await this.prisma.membership.findMany({
      where: { clubId: source.id, role: 'JAP', userId: { not: user.id } },
      select: { user: { select: { email: true } } },
    })
    const club = await this.prisma.$transaction(
      async (tx) => {
        // Verrou : deux acceptations, ou un tournoi créé pendant la reprise, passent l'un après l'autre
        await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${source.id} FOR UPDATE`
        const { count } = await tx.invitation.updateMany({
          where: { id: invitation.id, acceptedAt: null, revokedAt: null },
          data: { acceptedAt: new Date() },
        })
        if (!count)
          throw new BadRequestException({
            code: 'INVITATION_USED',
            message: 'Invitation introuvable ou déjà utilisée',
          })
        return targetId ? this.merge(tx, user, source, targetId) : this.promote(tx, user, source.id)
      },
      { timeout: 60_000 },
    )
    for (const { user: referee } of referees)
      await this.notify(clubTakenOverMail(referee.email, club.name, this.env.APP_URL))
    return club
  }

  private async promote(tx: Tx, user: AuthUser, clubId: string) {
    await tx.invitation.updateMany({
      where: { clubId, role: 'ADMIN', acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    await tx.membership.create({ data: { clubId, userId: user.id, role: 'ADMIN' } })
    return tx.club.update({
      where: { id: clubId },
      data: {
        provisional: false,
        dpaVersion: DPA_VERSION,
        dpaAcceptedAt: new Date(),
        dpaAcceptedById: user.id,
      },
    })
  }

  /** Verse tout le contenu du club provisoire dans un club existant, puis efface la coquille vide. */
  private async merge(tx: Tx, user: AuthUser, source: Club, targetId: string) {
    const target = await tx.club.findFirst({
      where: {
        id: targetId,
        provisional: false,
        memberships: { some: { userId: user.id, role: 'ADMIN' } },
      },
    })
    if (!target)
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Il faut être administrateur du club qui reprend les tournois',
      })
    const from = { clubId: source.id }
    const to = { clubId: target.id }

    await this.mergeCourts(tx, source.id, target.id)

    // Un joueur déjà dans le carnet du club (même licence) garde sa fiche ; son opposition à l'affichage est conservée
    await tx.$executeRaw`UPDATE "Player" t SET "hideName" = true FROM "Player" s
      WHERE s."clubId" = ${source.id} AND t."clubId" = ${target.id} AND t.licence = s.licence AND s."hideName"`
    await tx.$executeRaw`UPDATE "TeamMember" m SET "playerId" = t.id FROM "Player" s
      JOIN "Player" t ON t.licence = s.licence AND t."clubId" = ${target.id}
      WHERE s."clubId" = ${source.id} AND m."playerId" = s.id`
    await tx.$executeRaw`UPDATE "RegistrationShare" r SET "playerId" = t.id FROM "Player" s
      JOIN "Player" t ON t.licence = s.licence AND t."clubId" = ${target.id}
      WHERE s."clubId" = ${source.id} AND r."playerId" = s.id`
    await tx.$executeRaw`DELETE FROM "Player" s USING "Player" t
      WHERE s."clubId" = ${source.id} AND t."clubId" = ${target.id} AND t.licence = s.licence`
    await tx.player.updateMany({ where: from, data: to })

    await tx.tournament.updateMany({ where: from, data: to })
    await tx.invitation.updateMany({ where: { ...from, tournamentId: { not: null } }, data: to })
    await tx.animation.updateMany({ where: from, data: to })
    await tx.league.updateMany({ where: from, data: to })
    await tx.circuit.updateMany({ where: from, data: to })
    await tx.smsMessage.updateMany({ where: from, data: to })
    await tx.sponsorStat.updateMany({ where: from, data: to })

    const templates = (c: Club) => clubImportTemplatesSchema.catch([]).parse(c.importTemplates)
    const merged = await tx.club.update({
      where: { id: target.id },
      data: {
        smsCredits: { increment: source.smsCredits },
        importTemplates: [...templates(target), ...templates(source)].slice(0, 20) as never,
      },
    })
    await tx.club.delete({ where: { id: source.id } })
    return merged
  }

  /**
   * Même nom de piste : les matchs passent sur la piste du club. Sinon la piste suit, fermée si aucun tournoi à
   * venir ne s’en sert (l’historique garde son nom, le club ne voit pas de piste en trop).
   * Un club encore sans piste les garde ouvertes.
   */
  private async mergeCourts(tx: Tx, sourceId: string, targetId: string) {
    const existing = await tx.court.findMany({ where: { clubId: targetId } })
    const byName = new Map(existing.map((c) => [clubKey(c.name), c]))
    const courts = await tx.court.findMany({
      where: { clubId: sourceId },
      orderBy: { position: 'asc' },
      include: { tournaments: { select: { id: true, endsOn: true } } },
    })
    const today = isoDay(new Date())
    const replaced = new Map<string, string>()
    let position = Math.max(-1, ...existing.map((c) => c.position))
    for (const court of courts) {
      const same = byName.get(clubKey(court.name))
      if (!same) {
        position += 1
        const upcoming = court.tournaments.some((t) => isoDay(t.endsOn) >= today)
        await tx.court.update({
          where: { id: court.id },
          data: {
            clubId: targetId,
            position,
            active: court.active && (upcoming || !existing.length),
            mapX: null,
            mapY: null,
          },
        })
        continue
      }
      replaced.set(court.id, same.id)
      await tx.match.updateMany({ where: { courtId: court.id }, data: { courtId: same.id } })
      await tx.court.update({
        where: { id: same.id },
        data: { tournaments: { connect: court.tournaments.map(({ id }) => ({ id })) } },
      })
      await tx.court.delete({ where: { id: court.id } })
    }
    if (!replaced.size) return
    const closed = await tx.tournament.findMany({
      where: { clubId: sourceId, NOT: { courtClosures: { equals: [] } } },
      select: { id: true, courtClosures: true },
    })
    for (const t of closed)
      await tx.tournament.update({
        where: { id: t.id },
        data: {
          courtClosures: (t.courtClosures as { courtId: string }[]).map((c) => ({
            ...c,
            courtId: replaced.get(c.courtId) ?? c.courtId,
          })),
        },
      })
  }

  /** Le dernier JAP quitte un club provisoire : vide, le club disparaît ; sinon il faut d'abord le transmettre. */
  async abandon(tx: Tx, clubId: string) {
    const club = await tx.club.findUniqueOrThrow({
      where: { id: clubId },
      include: {
        _count: { select: { tournaments: true, leagues: true, circuits: true, animations: true } },
      },
    })
    if (!club.provisional) return false
    if (Object.values(club._count).some((n) => n > 0))
      throw new BadRequestException({
        code: 'LAST_JAP',
        message: 'Tu es seul à tenir ce club : transmets-le au club avant de le quitter',
      })
    await tx.club.delete({ where: { id: clubId } })
    return true
  }

  /** Un vrai club vient de se créer : les JA qui en tiennent un du même nom sont prévenus, rien n'est transmis d'office. */
  async announce(club: Pick<Club, 'name' | 'city'>) {
    const provisional = await this.prisma.club.findMany({
      where: { provisional: true },
      select: {
        name: true,
        city: true,
        memberships: { where: { role: 'JAP' }, select: { user: { select: { email: true } } } },
      },
    })
    const same = provisional.filter(
      (p) =>
        clubKey(p.name) === clubKey(club.name) &&
        (!p.city || !club.city || clubKey(p.city) === clubKey(club.city)),
    )
    // Un seul e-mail par JA, même s'il a ouvert ce club deux fois
    const referees = new Map(
      same.flatMap((p) => p.memberships.map((m) => [m.user.email, p.name] as const)),
    )
    for (const [email, name] of referees)
      await this.notify(clubArrivedMail(email, name, `${this.env.APP_URL}/club`))
  }

  /** E-mail d'information : un échec d'envoi n'annule pas ce qui vient d'être fait. */
  private async notify(mail: Parameters<MailService['send']>[0]) {
    try {
      await this.mail.send(mail)
    } catch (e) {
      this.logger.warn(`E-mail non envoyé : ${e instanceof Error ? e.message : e}`)
    }
  }
}
