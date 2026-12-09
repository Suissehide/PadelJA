import type { IncomingHttpHeaders } from 'node:http'
import { Injectable } from '@nestjs/common'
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
    return this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true },
    })
  }
}
