import { Injectable, type OnModuleInit } from '@nestjs/common'
import { Prisma } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { PrismaService } from '../prisma/prisma.service'
import { PushService } from '../push/push.service'

/** Données gardées 24 mois après l'archivage du tournoi (RGPD). */
const MONTHS = 24

/**
 * Purge RGPD (PJA-48), chaque nuit à 3 h. Tournois archivés depuis plus de 24 mois : résultats gardés
 * (tableaux, poules, scores) mais anonymisés ; contacts, convocations, SMS, notifications, incidents et journal
 * effacés ;
 * joueurs qui ne figurent que dans ces tournois renommés « Joueur anonymisé », sans licence ni contact.
 * Paires et joueurs rattachés à aucun tournoi sont supprimés.
 */
@Injectable()
export class PurgeService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly push: PushService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle('rgpd.purge', async () => void (await this.purge()), {
      cron: '0 3 * * *',
    })
  }

  async purge(now = new Date()) {
    const limit = new Date(now)
    limit.setMonth(limit.getMonth() - MONTHS)
    const old = { archivedAt: { lt: limit } }
    const ids = (
      await this.prisma.tournament.findMany({
        where: { ...old, anonymizedAt: null },
        select: { id: true },
      })
    ).map((t) => t.id)
    const tournamentId = { in: ids }
    // Joueurs présents uniquement dans des tournois à anonymiser (ou déjà anonymisés)
    const players = await this.prisma.player.findMany({
      where: {
        licence: { not: { startsWith: 'anon-' } },
        teamMembers: {
          some: { team: { registrations: { some: { event: { tournamentId } } } } },
          every: { team: { registrations: { every: { event: { tournament: old } } } } },
        },
      },
      select: { id: true },
    })
    await this.prisma.$transaction([
      this.prisma.convocation.deleteMany({ where: { tournamentId } }),
      this.prisma.tournamentMessage.deleteMany({ where: { tournamentId } }),
      this.prisma.smsMessage.deleteMany({ where: { tournamentId } }),
      this.prisma.notification.deleteMany({ where: { tournamentId } }),
      this.prisma.incident.deleteMany({ where: { tournamentId } }),
      this.prisma.invitation.deleteMany({ where: { tournamentId } }),
      this.prisma.importJob.deleteMany({ where: { tournamentId } }),
      this.prisma.tournamentLog.deleteMany({ where: { tournamentId } }),
      this.prisma.photo.deleteMany({ where: { tournamentId } }),
      this.prisma.registration.updateMany({
        where: { event: { tournamentId } },
        data: {
          contactEmail: null,
          contactPhone: null,
          availability: null,
          manageToken: null,
          validationReasons: [],
        },
      }),
      ...players.map((pl) =>
        this.prisma.player.update({
          where: { id: pl.id },
          data: {
            licence: `anon-${pl.id}`,
            firstName: 'Joueur',
            lastName: 'anonymisé',
            birthYear: null,
            clubName: null,
            email: null,
            phone: null,
            hideName: true,
          },
        }),
      ),
      this.prisma.tournament.updateMany({
        where: { id: tournamentId },
        data: { anonymizedAt: now, jaExpenses: Prisma.DbNull },
      }),
    ])
    const teams = await this.prisma.team.deleteMany({
      where: {
        registrations: { none: {} },
        matchesAsA: { none: {} },
        matchesAsB: { none: {} },
        createdAt: { lt: limit },
      },
    })
    const orphans = await this.prisma.player.deleteMany({
      where: { teamMembers: { none: {} }, updatedAt: { lt: limit } },
    })
    const push = await this.push.purgeExpired(now)
    return {
      tournaments: ids.length,
      players: players.length + orphans.count,
      teams: teams.count,
      pushTokens: push.count,
    }
  }
}
