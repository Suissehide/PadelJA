import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common'
import type { ClubRole, RefereeRole } from '../generated/prisma/client'
import type { AuthRequest } from './auth.types'

export const IS_PUBLIC = 'isPublic'
export const CLUB_ROLES = 'clubRoles'
export const TOURNAMENT_ROLES = 'tournamentRoles'

/** Route accessible sans connexion. Par défaut, toutes les routes exigent un utilisateur connecté. */
export const Public = () => SetMetadata(IS_PUBLIC, true)

/** Route réservée aux membres du club `:clubId` de l'URL ayant l'un des rôles listés (ex. `@ClubRoles('ADMIN')`). */
export const ClubRoles = (...roles: ClubRole[]) => SetMetadata(CLUB_ROLES, roles)

/**
 * Route réservée aux arbitres du tournoi `:tournamentId` de l'URL : `@TournamentRoles('JAP')` pour le
 * principal seul, `@TournamentRoles('ASSISTANT')` pour le principal et ses adjoints. L'admin du club organisateur passe toujours.
 */
export const TournamentRoles = (...roles: RefereeRole[]) => SetMetadata(TOURNAMENT_ROLES, roles)

export const ALLOW_DELETED = 'allowDeleted'
/** Route qui agit sur un tournoi de la corbeille (restaurer, consulter) ; les autres répondent 410. */
export const AllowDeleted = () => SetMetadata(ALLOW_DELETED, true)

export const ALLOW_CANCELLED = 'allowCancelled'
/** Écriture encore possible sur un tournoi annulé (argent à rendre, corbeille, copie) ; les autres répondent 409. */
export const AllowCancelled = () => SetMetadata(ALLOW_CANCELLED, true)

/** Utilisateur connecté, posé sur la requête par AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().user,
)

export const PLATFORM_ONLY = 'platformOnly'
/** Back-office plateforme (PJA-78) : équipe Padel JA (User.platformAdmin), jamais en « en tant que ». */
export const PlatformOnly = () => SetMetadata(PLATFORM_ONLY, true)
