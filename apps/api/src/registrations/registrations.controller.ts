import { Controller, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import {
  type CreateRegistrationInput,
  changeRegistrationStatusSchema,
  createRegistrationSchema,
  cutPreviewSchema,
  eventRegistrationsSchema,
  hideNameSchema,
  type PlayerInput,
  pairSolosSchema,
  playerInputSchema,
  registrationAvailabilitySchema,
  registrationTagsSchema,
  type SeedingInput,
  seedingSchema,
  shareRateSchema,
  swapSeedsSchema,
  validationDecisionSchema,
  withdrawSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { CurrentUser, TournamentRoles } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { RegistrationsService } from './registrations.service'
import { SharesService } from './shares.service'

/** Paires d'une épreuve. Le JAP et ses adjoints les gèrent ; chaque action renvoie la liste à jour. */
@ApiTags('registrations')
@Controller('tournaments/:tournamentId/events/:eventId/registrations')
@TournamentRoles('ASSISTANT')
export class RegistrationsController {
  constructor(
    private readonly registrations: RegistrationsService,
    private readonly shares: SharesService,
  ) {}

  /** Le JA forme une paire avec deux joueurs inscrits seuls. */
  @Post('pair')
  @ZodResponse(eventRegistrationsSchema, 201)
  pair(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(pairSolosSchema) body: z.infer<typeof pairSolosSchema>,
  ) {
    return this.registrations.pairSolos(tournamentId, eventId, body.registrationIds, user.id)
  }

  /** Tarif d'un joueur choisi par le JAP (null : retour au tarif d'office). */
  @Put(':registrationId/shares/:shareId/rate')
  @TournamentRoles('JAP')
  @ZodResponse(eventRegistrationsSchema)
  async shareRate(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('shareId') shareId: string,
    @ZodBody(shareRateSchema) body: z.infer<typeof shareRateSchema>,
  ) {
    await this.shares.setShareRate(tournamentId, shareId, body.rateId)
    return this.registrations.list(tournamentId, eventId)
  }

  @Get()
  @ZodResponse(eventRegistrationsSchema)
  list(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.registrations.list(tournamentId, eventId)
  }

  @Post()
  @ZodResponse(eventRegistrationsSchema, 201)
  create(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(createRegistrationSchema) body: CreateRegistrationInput,
  ) {
    return this.registrations.create(tournamentId, eventId, user.id, body)
  }

  /** Aperçu du cut (PJA-103) : qui serait retenu au poids si on le lançait maintenant. */
  @Get('cut')
  @ZodResponse(cutPreviewSchema)
  cutPreview(@Param('tournamentId') tournamentId: string, @Param('eventId') eventId: string) {
    return this.registrations.cutPreview(tournamentId, eventId)
  }

  /** Lance le cut tout de suite (le JAP n'attend pas la date réglée). */
  @Post('cut')
  @TournamentRoles('JAP')
  @ZodResponse(cutPreviewSchema, 201)
  async cut(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.registrations.cutPreview(tournamentId, eventId)
    return this.registrations.cut(eventId, user.id)
  }

  /** Poids FFT et ordre d'entrée (têtes de série) ; graine aléatoire enregistrée, ou imposée pour rejouer. */
  @Post('seeding')
  @TournamentRoles('JAP')
  @ZodResponse(eventRegistrationsSchema, 201)
  seed(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(seedingSchema) body: SeedingInput,
  ) {
    return this.registrations.seed(tournamentId, eventId, user.id, body)
  }

  @Post('seeding/swap')
  @TournamentRoles('JAP')
  @ZodResponse(eventRegistrationsSchema, 201)
  swap(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(swapSeedsSchema) body: z.infer<typeof swapSeedsSchema>,
  ) {
    return this.registrations.swapSeeds(tournamentId, eventId, user.id, body.a, body.b, body.reason)
  }

  /** Joueur 1 ou 2 opposé (ou non) à l'affichage public de son nom. */
  @Put(':registrationId/players/:position/hide-name')
  @ZodResponse(eventRegistrationsSchema)
  hideName(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @Param('position', ParseIntPipe) position: number,
    @CurrentUser() user: AuthUser,
    @ZodBody(hideNameSchema) body: z.infer<typeof hideNameSchema>,
  ) {
    return this.registrations.setHideName(
      tournamentId,
      eventId,
      registrationId,
      position === 2 ? 2 : 1,
      user.id,
      body.hideName,
    )
  }

  /** Disponibilités structurées de la paire (PJA-118). */
  @Put(':registrationId/availability')
  @ZodResponse(eventRegistrationsSchema)
  setAvailability(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @ZodBody(registrationAvailabilitySchema) body: z.infer<typeof registrationAvailabilitySchema>,
  ) {
    return this.registrations.setAvailability(
      tournamentId,
      eventId,
      registrationId,
      body.availabilitySlots,
    )
  }

  /** Étiquettes de couleur du JA (PJA-117). */
  @Put(':registrationId/tags')
  @ZodResponse(eventRegistrationsSchema)
  setTags(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @ZodBody(registrationTagsSchema) body: z.infer<typeof registrationTagsSchema>,
  ) {
    return this.registrations.setTags(tournamentId, eventId, registrationId, body.tags)
  }

  /** Corriger le joueur 1 ou 2, ou le remplacer (changement de partenaire). */
  @Put(':registrationId/players/:position')
  @ZodResponse(eventRegistrationsSchema)
  setPlayer(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @Param('position', ParseIntPipe) position: number,
    @CurrentUser() user: AuthUser,
    @ZodBody(playerInputSchema) body: PlayerInput,
  ) {
    return this.registrations.setPlayer(
      tournamentId,
      eventId,
      registrationId,
      position === 2 ? 2 : 1,
      user.id,
      body,
    )
  }

  @Post(':registrationId/status')
  @ZodResponse(eventRegistrationsSchema, 201)
  status(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(changeRegistrationStatusSchema) body: z.infer<typeof changeRegistrationStatusSchema>,
  ) {
    return this.registrations.changeStatus(
      tournamentId,
      eventId,
      registrationId,
      user.id,
      body.status,
    )
  }

  @Post(':registrationId/decision')
  @ZodResponse(eventRegistrationsSchema, 201)
  decide(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(validationDecisionSchema) body: z.infer<typeof validationDecisionSchema>,
  ) {
    return this.registrations.decide(tournamentId, eventId, registrationId, user.id, body)
  }

  @Post(':registrationId/withdraw')
  @ZodResponse(eventRegistrationsSchema, 201)
  withdraw(
    @Param('tournamentId') tournamentId: string,
    @Param('eventId') eventId: string,
    @Param('registrationId') registrationId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(withdrawSchema) body: z.infer<typeof withdrawSchema>,
  ) {
    return this.registrations.withdraw(tournamentId, eventId, registrationId, user.id, body.promote)
  }
}
