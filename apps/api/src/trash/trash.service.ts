import { ConflictException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common'
import { canCancelTournament, TRASH_DAYS } from '@padelja/shared'
import type { AuthUser } from '../auth/auth.types'
import { canActOnTournament } from '../auth/permissions'
import { CancellationService } from '../cancellation/cancellation.service'
import { clubRolesOf } from '../clubs/club-roles'
import { loadEnv } from '../config/env'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { REFUNDABLE } from '../payments/payments.service'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'
import { TournamentsService } from '../tournaments/tournaments.service'
import { restoreRequestMail } from './trash.mails'

const DAY = 86_400_000
const isoDay = (d: Date) => d.toISOString().slice(0, 10)
const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })

/**
 * Corbeille : un tournoi supprimé quitte les pages publiques tout de suite (page « annulé » à la place),
 * ses paires sont désistées et remboursées, il reste récupérable 30 jours puis il est effacé chaque nuit.
 */
@Injectable()
export class TrashService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cancellation: CancellationService,
    private readonly tournaments: TournamentsService,
    private readonly mail: MailService,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle('trash.purge', async () => void (await this.purgeExpired()), {
      cron: '30 3 * * *',
    })
  }

  async trash(tournamentId: string, userId: string, reason: string) {
    const t = await this.prisma.tournament.findUnique({ where: { id: tournamentId } })
    if (!t) throw notFound()
    if (t.deletedAt)
      throw new ConflictException({ code: 'ALREADY_DELETED', message: 'Tournoi déjà supprimé' })
    let pairs = 0
    let refunded = 0
    // Brouillon ou tournoi déjà joué : personne à prévenir ; sinon tout est annulé, remboursé et annoncé
    if (canCancelTournament(t.status)) {
      const r = await this.cancellation.cancelForTrash(tournamentId, userId, reason)
      pairs = r.withdrawn
      refunded = r.refunding
    }
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { deletedAt: new Date(), deletedById: userId, deleteReason: reason },
    })
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        userId,
        action: 'tournament.deleted',
        details: { reason, pairs, refunded },
      },
    })
    return this.item(tournamentId)
  }

  async restore(tournamentId: string, userId: string) {
    await this.deletedOrThrow(tournamentId)
    await this.prisma.tournament.update({
      where: { id: tournamentId },
      data: { deletedAt: null, deletedById: null, deleteReason: null },
    })
    await this.prisma.tournamentLog.create({
      data: { tournamentId, userId, action: 'tournament.restored', details: {} },
    })
    return this.tournaments.get(tournamentId)
  }

  /** Effacement définitif, avant les 30 jours ou par la tâche de nuit. */
  async erase(tournamentId: string) {
    await this.deletedOrThrow(tournamentId)
    // Un remboursement encore dû disparaîtrait avec le paiement
    const owed = await this.prisma.payment.count({
      where: {
        registration: { event: { tournamentId } },
        refundDueAt: { not: null },
        status: { in: [...REFUNDABLE] },
      },
    })
    if (owed)
      throw new ConflictException({
        code: 'REFUNDS_PENDING',
        message: 'Des remboursements ne sont pas terminés : le tournoi ne peut pas être effacé',
      })
    await this.prisma.$transaction([
      this.prisma.payment.deleteMany({ where: { registration: { event: { tournamentId } } } }),
      this.prisma.tournament.delete({ where: { id: tournamentId } }),
    ])
  }

  async purgeExpired(now = new Date()) {
    const old = await this.prisma.tournament.findMany({
      where: { deletedAt: { lt: new Date(now.getTime() - TRASH_DAYS * DAY) } },
      select: { id: true },
    })
    let erased = 0
    // Un tournoi aux remboursements en attente reste, les autres partent
    for (const { id } of old)
      await this.erase(id).then(
        () => erased++,
        () => undefined,
      )
    return erased
  }

  async list(clubId: string) {
    const rows = await this.prisma.tournament.findMany({
      where: { clubId, deletedAt: { not: null } },
      orderBy: { deletedAt: 'desc' },
      select: { id: true },
    })
    return Promise.all(rows.map((r) => this.item(r.id)))
  }

  /** Lecture seule : paires remboursées et journal ; l'adjoint n'y voit que de quoi demander la restauration. */
  async deleted(tournamentId: string, user: AuthUser) {
    const t = await this.deletedOrThrow(tournamentId)
    const referee = await this.prisma.tournamentReferee.findFirst({
      where: { tournamentId, userId: user.id },
      select: { role: true },
    })
    const canRestore = canActOnTournament(
      ['JAP'],
      referee?.role ?? null,
      await clubRolesOf(this.prisma, user.id, t.clubId),
    )
    const regs = canRestore
      ? await this.prisma.registration.findMany({
          where: { event: { tournamentId } },
          orderBy: [{ event: { createdAt: 'asc' } }, { createdAt: 'asc' }],
          include: {
            event: true,
            payments: { select: { refundedCents: true } },
            team: {
              include: { members: { orderBy: { position: 'asc' }, include: { player: true } } },
            },
          },
        })
      : []
    return {
      ...(await this.item(tournamentId)),
      clubId: t.clubId,
      clubName: t.club.name,
      endsOn: isoDay(t.endsOn),
      canRestore,
      teams: regs.map((r) => ({
        id: r.id,
        names: r.team.members.map((m) => m.player.lastName).join(' / '),
        event: eventLabel(r.event),
        refundedCents: r.payments.reduce((sum, p) => sum + p.refundedCents, 0),
      })),
      log: canRestore ? await this.tournaments.logs(tournamentId) : [],
    }
  }

  /** L'adjoint demande à l'admin qui a supprimé le tournoi (à défaut, aux admins du club) de le restaurer. */
  async requestRestore(tournamentId: string, user: AuthUser, message: string) {
    const t = await this.deletedOrThrow(tournamentId)
    const admins = t.deletedById
      ? await this.prisma.user.findMany({ where: { id: t.deletedById }, select: { email: true } })
      : await this.prisma.user.findMany({
          where: { memberships: { some: { clubId: t.clubId, role: 'ADMIN' } } },
          select: { email: true },
        })
    const url = `${loadEnv().APP_URL}/tournois?vue=corbeille&id=${tournamentId}`
    for (const a of admins)
      await this.mail.send(
        restoreRequestMail(a.email, t.name, user.name || user.email, message, url),
      )
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        userId: user.id,
        action: 'tournament.restoreRequested',
        details: { message },
      },
    })
    return { sentTo: admins.length }
  }

  private async deletedOrThrow(tournamentId: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: { club: { select: { name: true } } },
    })
    if (!t?.deletedAt) throw notFound()
    return { ...t, deletedAt: t.deletedAt }
  }

  private async item(tournamentId: string) {
    const t = await this.deletedOrThrow(tournamentId)
    const [by, log] = await Promise.all([
      t.deletedById
        ? this.prisma.user.findUnique({
            where: { id: t.deletedById },
            select: { name: true, email: true },
          })
        : null,
      this.prisma.tournamentLog.findFirst({
        where: { tournamentId, action: 'tournament.deleted' },
        orderBy: { createdAt: 'desc' },
      }),
    ])
    const details = (log?.details ?? {}) as { pairs?: number; refunded?: number }
    return {
      id: t.id,
      code: t.code,
      name: t.name,
      startsOn: isoDay(t.startsOn),
      status: t.status,
      deletedAt: t.deletedAt.toISOString(),
      deletedBy: by ? by.name || by.email : null,
      reason: t.deleteReason,
      purgeAt: new Date(t.deletedAt.getTime() + TRASH_DAYS * DAY).toISOString(),
      pairs: details.pairs ?? 0,
      refunded: details.refunded ?? 0,
    }
  }
}
