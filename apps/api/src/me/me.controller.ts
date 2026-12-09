import { Controller, Delete, Get, Header, HttpCode, Param, Patch, UseGuards } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  meSchema,
  myStatsSchema,
  myTournamentsSchema,
  type UpdateMeInput,
  updateMeSchema,
} from '@padelja/shared'
import { CurrentUser, Public } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { MeService } from './me.service'
import { PlayerService } from './player.service'

/** Compte connecté. Sessions actives et déconnexion à distance : routes Better Auth (/api/auth/list-sessions, /revoke-session). */
@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(
    private readonly me: MeService,
    private readonly player: PlayerService,
  ) {}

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
    return { ...(await this.me.export(user.id)), tournaments }
  }

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUser() user: AuthUser) {
    await this.me.delete(user.id)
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
  calendar(@Param('token') token: string) {
    return this.player.calendar(token)
  }
}
