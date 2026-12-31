import {
  type CanActivate,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { clubRolesOf } from '../clubs/club-roles'
import type { ClubRole, RefereeRole } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import {
  ALLOW_CANCELLED,
  ALLOW_DELETED,
  CLUB_ROLES,
  IS_PUBLIC,
  PLATFORM_ONLY,
  TOURNAMENT_ROLES,
} from './auth.decorators'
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

    if (
      this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY, targets) &&
      (!user.platformAdmin || user.impersonatedBy)
    )
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Réservé à l’équipe Padel JA' })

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
        select: {
          clubId: true,
          deletedAt: true,
          status: true,
          referees: { where: { userId: user.id }, select: { role: true } },
        },
      })
      if (!tournament)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
      const clubRolesOfUser = await this.clubRolesOf(user.id, tournament.clubId)
      const refereeRole = tournament.referees[0]?.role ?? null
      // Tournoi supprimé : tout membre du club ou arbitre l'apprend (410) ; la consultation et la
      // demande de restauration (ASSISTANT, AllowDeleted) lui restent ouvertes
      const member = clubRolesOfUser.length > 0 || refereeRole !== null
      const allowDeleted = this.reflector.getAllAndOverride<boolean>(ALLOW_DELETED, targets)
      const canAct = canActOnTournament(tournamentRoles, refereeRole, clubRolesOfUser)
      if (tournament.deletedAt && member && !allowDeleted)
        throw new GoneException({
          code: 'TOURNAMENT_DELETED',
          message: 'Ce tournoi a été supprimé',
          details: { canRestore: canActOnTournament(['JAP'], refereeRole, clubRolesOfUser) },
        })
      const memberMayAsk = tournament.deletedAt && member && tournamentRoles.includes('ASSISTANT')
      if (!canAct && !memberMayAsk)
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Réservé aux arbitres du tournoi',
        })
      if (
        tournament.status === 'CANCELLED' &&
        request.method !== 'GET' &&
        !allowDeleted &&
        !this.reflector.getAllAndOverride<boolean>(ALLOW_CANCELLED, targets)
      )
        throw new ConflictException({
          code: 'TOURNAMENT_CANCELLED',
          message: 'Tournoi annulé : il ne se modifie plus',
        })
    }
    return true
  }

  private clubRolesOf(userId: string, clubId: string): Promise<ClubRole[]> {
    return clubRolesOf(this.prisma, userId, clubId)
  }

  private param(request: AuthRequest, name: string): string {
    const value = request.params?.[name]
    if (typeof value !== 'string') throw new Error(`La route doit avoir un paramètre :${name}`)
    return value
  }
}
