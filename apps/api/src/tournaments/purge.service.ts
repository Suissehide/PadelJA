import { Injectable, type OnModuleInit } from '@nestjs/common'
import { JobsService } from '../jobs/jobs.service'
import { PrismaService } from '../prisma/prisma.service'
import { PushService } from '../push/push.service'

/** Données gardées 24 mois après l'archivage du tournoi (RGPD). */
const MONTHS = 24

/**
 * Purge RGPD (PJA-48), chaque nuit à 3 h : tournois archivés depuis plus de 24 mois (inscriptions, matchs,
 * convocations, journal partent avec), puis paires et joueurs qui ne figurent plus dans aucun tournoi.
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
    const tournaments = await this.prisma.tournament.deleteMany({
      where: { archivedAt: { lt: limit } },
    })
    const teams = await this.prisma.team.deleteMany({
      where: {
        registrations: { none: {} },
        matchesAsA: { none: {} },
        matchesAsB: { none: {} },
        createdAt: { lt: limit },
      },
    })
    const players = await this.prisma.player.deleteMany({
      where: { teamMembers: { none: {} }, updatedAt: { lt: limit } },
    })
    const push = await this.push.purgeExpired(now)
    return {
      tournaments: tournaments.count,
      teams: teams.count,
      players: players.count,
      pushTokens: push.count,
    }
  }
}
