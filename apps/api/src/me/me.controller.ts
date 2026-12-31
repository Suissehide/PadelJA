import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import {
  type FavoritePartnerInput,
  favoritePartnerInputSchema,
  favoritePartnerSchema,
  type Locale,
  licenceSchema,
  meSchema,
  myPaymentsSchema,
  myPlayerProfileSchema,
  myStatsSchema,
  myTournamentsSchema,
  sharedPlayerProfileSchema,
  type UpdateMeInput,
  type UpdatePlayerProfileInput,
  updateMeSchema,
  updatePlayerProfileSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { ClubRoles, CurrentUser, Public } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { UrlLocale } from '../common/ui-locale'
import { ZodBody, ZodResponse, ZodValidationPipe } from '../common/zod'
import { NotificationsService } from '../notifications/notifications.service'
import { MeService } from './me.service'
import { PlayerService } from './player.service'
import { ProfileService } from './profile.service'

/** Compte connecté. Sessions actives et déconnexion à distance : routes Better Auth (/api/auth/list-sessions, /revoke-session). */
@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    private readonly me: MeService,
    private readonly player: PlayerService,
    private readonly profile: ProfileService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Profil joueur, repris à chaque inscription ; à la première visite, une proposition à vérifier. */
  @Get('player')
  @ZodResponse(myPlayerProfileSchema)
  async playerProfile(@CurrentUser() user: AuthUser) {
    const saved = await this.profile.get(user.id)
    return saved
      ? { ...saved, saved: true }
      : { ...(await this.profile.suggestion(user.id)), saved: false }
  }

  @Put('player')
  @ZodResponse(myPlayerProfileSchema)
  async savePlayerProfile(
    @CurrentUser() user: AuthUser,
    @ZodBody(updatePlayerProfileSchema) body: UpdatePlayerProfileInput,
  ) {
    return { ...(await this.profile.save(user.id, body)), saved: true }
  }

  /** Partenaires favoris : la paire se remplit en un clic à l'inscription. */
  @Get('partners')
  @ZodResponse(z.array(favoritePartnerSchema))
  partners(@CurrentUser() user: AuthUser) {
    return this.profile.partners(user.id)
  }

  @Post('partners')
  @ZodResponse(favoritePartnerSchema, 201)
  addPartner(
    @CurrentUser() user: AuthUser,
    @ZodBody(favoritePartnerInputSchema) body: FavoritePartnerInput,
  ) {
    return this.profile.addPartner(user.id, body)
  }

  @Delete('partners/:id')
  @HttpCode(204)
  async removePartner(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.profile.removePartner(user.id, id)
  }

  /** Historique des paiements du joueur (parts, paire, remboursements). */
  @Get('payments')
  @ZodResponse(myPaymentsSchema)
  payments(@CurrentUser() user: AuthUser) {
    return this.profile.payments(user.id)
  }

  /** Espace joueur (PJA-65) : tournois rattachés par l'e-mail, convocations, résultats, statistiques. */
  @Get('tournaments')
  @ZodResponse(myTournamentsSchema)
  tournaments(@CurrentUser() user: AuthUser) {
    return this.player.tournaments(user.id)
  }

  /** Statistiques de jeu (PJA-109) : privées, visibles du seul joueur. */
  @Get('stats')
  @ZodResponse(myStatsSchema)
  stats(@CurrentUser() user: AuthUser) {
    return this.player.stats(user.id)
  }

  @Get()
  @ZodResponse(meSchema)
  async get(@CurrentUser() user: AuthUser) {
    return { ...(await this.me.get(user.id)), impersonatedBy: user.impersonatedBy ?? null }
  }

  @Patch()
  @ZodResponse(meSchema)
  update(@CurrentUser() user: AuthUser, @ZodBody(updateMeSchema) body: UpdateMeInput) {
    return this.me.update(user.id, body)
  }

  /** Export des données du compte (RGPD), téléchargé en JSON. */
  @Get('export')
  @Header('Content-Disposition', 'attachment; filename="padelja-mes-donnees.json"')
  async export(@CurrentUser() user: AuthUser) {
    const { tournaments } = await this.player.tournaments(user.id)
    return {
      ...(await this.me.export(user.id)),
      playerProfile: await this.profile.get(user.id),
      partners: await this.profile.partners(user.id),
      notifications: (await this.notifications.mine(user.id)).prefs,
      spotWatches: (await this.notifications.watches(user.id)).eventIds,
      tournaments,
    }
  }

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUser() user: AuthUser) {
    await this.me.delete(user.id)
  }
}

/**
 * Profil joueur partagé, retrouvé par un JA à partir de la licence pour remplir une inscription.
 * Seulement les joueurs qui l'ont permis, recherche exacte (pas d'annuaire), débit limité.
 */
@ApiTags('clubs')
@UseGuards(ThrottlerGuard)
@Controller('clubs')
export class ClubPlayerProfilesController {
  constructor(private readonly profile: ProfileService) {}

  @Get(':clubId/player-profiles/:licence')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ZodResponse(sharedPlayerProfileSchema)
  find(@Param('licence', new ZodValidationPipe(licenceSchema)) licence: string) {
    return this.profile.forClubs(licence)
  }
}

/** Abonnement calendrier (.ics) par lien secret : les agendas ne transmettent pas de session. */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/calendar')
export class CalendarController {
  constructor(private readonly player: PlayerService) {}

  @Get(':token')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Content-Disposition', 'inline; filename="padelja.ics"')
  calendar(@Param('token') token: string, @UrlLocale() locale: Locale) {
    return this.player.calendar(token, locale)
  }
}
