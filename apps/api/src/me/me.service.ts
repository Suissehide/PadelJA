import { Injectable } from '@nestjs/common'
import type { UpdateMeInput } from '@padelja/shared'
import { PrismaService } from '../prisma/prisma.service'

const ME = {
  id: true,
  email: true,
  name: true,
  licence: true,
  japLevel: true,
  platformAdmin: true,
} as const

@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  get(userId: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: ME })
  }

  update(userId: string, input: UpdateMeInput) {
    return this.prisma.user.update({ where: { id: userId }, data: input, select: ME })
  }

  /** Export RGPD : tout ce que le compte contient, en JSON (sans jetons ni secrets). */
  async export(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        ...ME,
        createdAt: true,
        accounts: { select: { providerId: true, createdAt: true } },
        sessions: {
          select: { createdAt: true, expiresAt: true, ipAddress: true, userAgent: true },
        },
        memberships: { select: { role: true, createdAt: true, club: { select: { name: true } } } },
        referees: {
          select: {
            role: true,
            tournament: { select: { code: true, name: true, startsOn: true } },
          },
        },
        matchEvents: { select: { type: true, createdAt: true, matchId: true } },
      },
    })
    return { exportedAt: new Date().toISOString(), user }
  }

  /** Suppression du compte : sessions, connexions et rôles partent avec ; le journal des matchs garde l'action, sans l'auteur. */
  async delete(userId: string) {
    await this.prisma.user.delete({ where: { id: userId } })
  }
}
