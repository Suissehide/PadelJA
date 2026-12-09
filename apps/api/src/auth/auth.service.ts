import type { IncomingHttpHeaders } from 'node:http'
import { ForbiddenException, Injectable } from '@nestjs/common'
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node'
import { loadEnv } from '../config/env'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import type { AuthUser } from './auth.types'
import { type Auth, createAuth } from './better-auth'

@Injectable()
export class AuthService {
  private readonly devHeader = loadEnv().DEV_AUTH_HEADER
  readonly auth: Auth
  /** Handler Express des routes /api/auth/* (lien magique, Google, Apple, sessions, déconnexion). */
  readonly handler: ReturnType<typeof toNodeHandler>

  constructor(
    private readonly prisma: PrismaService,
    mail: MailService,
  ) {
    this.auth = createAuth(prisma, loadEnv(), (content) => mail.send(content))
    this.handler = toNodeHandler(this.auth)
  }

  /**
   * Utilisateur à l'origine de la requête (session Better Auth), ou null.
   * En dev (DEV_AUTH_HEADER=true), l'en-tête `x-dev-user-id` connecte aussi un compte du seed.
   */
  async resolveUser(headers: IncomingHttpHeaders): Promise<AuthUser | null> {
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(headers) })
    const devId = this.devHeader ? headers['x-dev-user-id'] : undefined
    const id = session?.user.id ?? (typeof devId === 'string' ? devId : undefined)
    if (!id) return null
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, platformAdmin: true },
    })
    const target = headers['x-impersonate']
    if (!user || typeof target !== 'string' || !target) return user
    return this.impersonate(user, target)
  }

  /**
   * Connexion « en tant que » (PJA-78) : réservée aux admins plateforme, et seulement après une ouverture
   * journalisée (POST /platform/impersonate) de moins de 8 h ; sinon refus, jamais d'accès silencieux.
   */
  private async impersonate(admin: AuthUser, targetId: string): Promise<AuthUser> {
    const since = new Date(Date.now() - 8 * 3_600_000)
    const logged =
      admin.platformAdmin &&
      (await this.prisma.auditLog.findFirst({
        where: {
          actorId: admin.id,
          action: 'impersonate.start',
          target: targetId,
          createdAt: { gte: since },
        },
      }))
    if (!logged)
      throw new ForbiddenException({
        code: 'IMPERSONATION_REFUSED',
        message: 'Connexion « en tant que » non autorisée',
      })
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, email: true, name: true },
    })
    if (!target)
      throw new ForbiddenException({ code: 'IMPERSONATION_REFUSED', message: 'Compte introuvable' })
    return { ...target, impersonatedBy: admin.id }
  }
}
