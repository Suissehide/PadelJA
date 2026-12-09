import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { ClubRole, RefereeRole } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { CLUB_ROLES, IS_PUBLIC, TOURNAMENT_ROLES } from './auth.decorators'
import { AuthService } from './auth.service'
import type { AuthRequest } from './auth.types'
import { canActOnTournament } from './permissions'

/**
 * Guard global : toute route exige un utilisateur connecté, sauf `@Public()` ; `@ClubRoles(...)` pour le
 * club `:clubId`, `@TournamentRoles(...)` pour les arbitres du tournoi `:tournamentId`.
 * Identification : session Better Auth (cookie), ou en dev l'en-tête `x-dev-user-id`.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true
    const targets = [context.getHandler(), context.getClass()]
    const request = context.switchToHttp().getRequest<AuthRequest>()
    const user = await this.auth.resolveUser(request.headers)
    if (user) request.user = user
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true
    if (!user)
      throw new UnauthorizedException({ code: 'AUTH_REQUIRED', message: 'Connexion requise' })

    const clubRoles = this.reflector.getAllAndOverride<ClubRole[] | undefined>(CLUB_ROLES, targets)
    if (clubRoles?.length) {
      const clubId = this.param(request, 'clubId')
      const roles = await this.clubRolesOf(user.id, clubId)
      if (!roles.some((r) => clubRoles.includes(r)))
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Réservé aux membres du club' })
    }

    const tournamentRoles = this.reflector.getAllAndOverride<RefereeRole[] | undefined>(
      TOURNAMENT_ROLES,
      targets,
    )
    if (tournamentRoles?.length) {
      const tournamentId = this.param(request, 'tournamentId')
      const tournament = await this.prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: { clubId: true, referees: { where: { userId: user.id }, select: { role: true } } },
      })
      if (!tournament)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
      const clubRolesOfUser = await this.clubRolesOf(user.id, tournament.clubId)
      const refereeRole = tournament.referees[0]?.role ?? null
      if (!canActOnTournament(tournamentRoles, refereeRole, clubRolesOfUser))
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Réservé aux arbitres du tournoi',
        })
    }
    return true
  }

  private async clubRolesOf(userId: string, clubId: string): Promise<ClubRole[]> {
    const rows = await this.prisma.membership.findMany({
      where: { userId, clubId },
      select: { role: true },
    })
    return rows.map((r) => r.role)
  }

  private param(request: AuthRequest, name: string): string {
    const value = request.params?.[name]
    if (typeof value !== 'string') throw new Error(`La route doit avoir un paramètre :${name}`)
    return value
  }
}
