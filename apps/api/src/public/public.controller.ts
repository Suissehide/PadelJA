import {
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common'
import { ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import {
  confirmCheckoutSchema,
  convocationResponseSchema,
  knownPlayerSchema,
  type Locale,
  licenceSchema,
  managedRegistrationSchema,
  onlineRegistrationResultSchema,
  onlineRegistrationSchema,
  postponeAnswerSchema,
  publicConvocationSchema,
  publicLiveSchema,
  publicTournamentSchema,
  publicTournamentStateSchema,
  redirectUrlSchema,
  registrationPageSchema,
  shareCheckoutSchema,
  shareKindSchema,
  sharePageSchema,
  shareSchema,
  tournamentCodeSchema,
  tournamentSearchQuerySchema,
  tournamentSearchResultSchema,
  updateManagedRegistrationSchema,
} from '@padelja/shared'
import QRCode from 'qrcode'
import { z } from 'zod'
import { Public } from '../auth/auth.decorators'
import { UiLocale, UrlLocale } from '../common/ui-locale'
import { ZodBody, ZodResponse, ZodValidationPipe } from '../common/zod'
import { loadEnv } from '../config/env'
import { ConvocationsService } from '../draws/convocations.service'
import { PodiumService } from '../draws/podium.service'
import { TournamentsService } from '../tournaments/tournaments.service'
import { OG_PAGES, type OgPage, ogHtml, ogText } from './og'
import { PublicService } from './public.service'
import { RegistrationService } from './registration.service'

/** Lecture seule, sans compte, limitée en débit par IP (PUBLIC_RATE_LIMIT par minute). */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public')
export class PublicController {
  constructor(
    private readonly tournaments: TournamentsService,
    private readonly convocations: ConvocationsService,
    private readonly live: PublicService,
    private readonly registration: RegistrationService,
    private readonly podium: PodiumService,
  ) {}

  /** Visuel podium à partager (PJA-76) : PNG carré (1080²) ou story (1080 x 1920), aux couleurs du club. */
  @Get('tournaments/:code/podium.png')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiProduces('image/png')
  @ApiQuery({ name: 'event', required: false })
  @ApiQuery({ name: 'format', required: false, enum: ['square', 'story'] })
  async podiumPng(
    @Param('code') code: string,
    @UrlLocale() locale: Locale,
    @Query('event') event?: string,
    @Query('format') format?: string,
  ) {
    return new StreamableFile(
      await this.podium.png(code, event, format === 'story' ? 'story' : 'square', locale),
    )
  }

  /** QR vers la page publique du tournoi (mode TV, PJA-105) : seulement le code, aucune donnée lue. */
  @Get('tournaments/:code/qr.png')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiProduces('image/png')
  async qrPng(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return new StreamableFile(
      await QRCode.toBuffer(`${loadEnv().APP_URL}/t/${code.toUpperCase()}`, {
        margin: 1,
        width: 360,
      }),
    )
  }

  /** Affiche d'annonce du tournoi (PJA-104) : carré, story ou A4, gabarit clair ou encre. */
  @Get('tournaments/:code/poster.png')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiProduces('image/png')
  @ApiQuery({ name: 'format', required: false, enum: ['square', 'story', 'a4'] })
  @ApiQuery({ name: 'template', required: false, enum: ['clair', 'encre'] })
  async posterPng(
    @Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string,
    @UrlLocale() locale: Locale,
    @Query('format') format?: string,
    @Query('template') template?: string,
  ) {
    return new StreamableFile(
      await this.podium.posterPng(
        code,
        format === 'story' || format === 'a4' ? format : 'square',
        template === 'encre' ? 'encre' : 'clair',
        locale,
      ),
    )
  }

  /** Partage en un geste (PJA-91) : texte WhatsApp, lien de la page publique et chemin de l'image. */
  @Get('tournaments/:code/share')
  @ZodResponse(shareSchema)
  @ApiQuery({ name: 'kind', enum: ['schedule', 'pools', 'draw', 'match'] })
  @ApiQuery({ name: 'event', required: false })
  @ApiQuery({ name: 'match', required: false })
  share(
    @Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string,
    @Query('kind', new ZodValidationPipe(shareKindSchema)) kind: z.infer<typeof shareKindSchema>,
    @UiLocale() locale: Locale,
    @Query('event') event?: string,
    @Query('match') match?: string,
  ) {
    return this.live.share(code, kind, event, match, locale)
  }

  /**
   * Aperçu des liens partagés : nginx (deploy/app/nginx.conf) envoie ici les robots d'aperçu qui ouvrent
   * /t/:code, /inscription/:code ou /podium/:code. Code inconnu : aperçu générique, jamais d'erreur.
   */
  @Get('og/:page/:code')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiProduces('text/html')
  async og(@Param('page') page: string, @Param('code') raw: string) {
    const env = loadEnv()
    const kind: OgPage = (OG_PAGES as readonly string[]).includes(page) ? (page as OgPage) : 't'
    const parsed = tournamentCodeSchema.safeParse(raw)
    const t = parsed.success ? await this.live.og(parsed.data) : null
    if (!t) return ogHtml({ url: env.APP_URL, image: null })
    return ogHtml({
      url: `${env.APP_URL}/${kind}/${t.code}`,
      // L'état dans l'adresse : une image nouvelle quand le tournoi passe en direct puis aux résultats
      image: `${env.BETTER_AUTH_URL}/public/tournaments/${t.code}/og.png?s=${t.status.toLowerCase()}`,
      ...ogText(kind, t),
    })
  }

  /** Image de l'aperçu de lien, 1200 x 630. */
  @Get('tournaments/:code/og.png')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'public, max-age=600')
  @ApiProduces('image/png')
  async ogPng(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return new StreamableFile(await this.live.ogPng(code))
  }

  /** Image du partage (PJA-91), même charte que le podium. */
  @Get('tournaments/:code/share.png')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiProduces('image/png')
  @ApiQuery({ name: 'kind', enum: ['schedule', 'pools', 'draw', 'match'] })
  @ApiQuery({ name: 'event', required: false })
  @ApiQuery({ name: 'match', required: false })
  async sharePng(
    @Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string,
    @Query('kind', new ZodValidationPipe(shareKindSchema)) kind: z.infer<typeof shareKindSchema>,
    @UrlLocale() locale: Locale,
    @Query('event') event?: string,
    @Query('match') match?: string,
  ) {
    return new StreamableFile(await this.live.sharePng(code, kind, event, match, locale))
  }

  /** Recherche de tournois côté joueur (PJA-97) : places restantes en direct. */
  @Get('tournaments')
  @ApiQuery({ name: 'city', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'gender', required: false, enum: ['MEN', 'WOMEN', 'MIXED'] })
  @ApiQuery({ name: 'from', required: false })
  @ZodResponse(tournamentSearchResultSchema)
  search(
    @Query(new ZodValidationPipe(tournamentSearchQuerySchema)) q: z.infer<
      typeof tournamentSearchQuerySchema
    >,
  ) {
    return this.registration.search(q)
  }

  /** Code sans tournoi visible : annulé par le club, ou mal tapé (tournoi au code voisin). */
  @Get('tournaments/:code/state')
  @ZodResponse(publicTournamentStateSchema)
  state(@Param('code', new ZodValidationPipe(z.string().max(40))) code: string) {
    return this.registration.state(code)
  }

  /** « Ajouter à mon agenda » : fichier .ics du tournoi. */
  @Get('tournaments/:code/agenda.ics')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @ApiProduces('text/calendar')
  agenda(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return this.registration.ics(code)
  }

  @Get('tournaments/:code')
  @ZodResponse(publicTournamentSchema)
  tournament(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return this.tournaments.getPublic(code)
  }

  /** Page publique : ordre de jeu, tableaux, poules et résultats ; la page se recharge sur le canal public. */
  @Get('tournaments/:code/live')
  @ZodResponse(publicLiveSchema)
  liveView(@Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string) {
    return this.live.view(code)
  }

  /** Lien de convocation ouvert par un joueur : accusé de lecture. */
  @Get('convocations/:id')
  @ZodResponse(publicConvocationSchema)
  convocation(@Param('id') id: string) {
    return this.convocations.read(id)
  }

  /** Réponse du joueur : « Je confirme » ou « Je ne peux pas » (PJA-120). */
  @Post('convocations/:id/response')
  @UseGuards(ThrottlerGuard)
  @ZodResponse(publicConvocationSchema, 201)
  respond(
    @Param('id') id: string,
    @ZodBody(convocationResponseSchema) body: z.infer<typeof convocationResponseSchema>,
  ) {
    return this.convocations.respond(id, body.response, body.at)
  }

  // ---------- Inscription en ligne (PJA-53) ----------

  /** Épreuves ouvertes à l'inscription : places restantes, liste d'attente, date limite. */
  @Get('tournaments/:code/registration')
  @ZodResponse(registrationPageSchema)
  registrationPage(
    @Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string,
    @UiLocale() locale: Locale,
  ) {
    return this.registration.page(code, locale)
  }

  /** Joueur déjà connu du club par sa licence, pour pré-remplir le formulaire ; débit limité contre l'énumération. */
  @Get('tournaments/:code/players/:licence')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse(knownPlayerSchema)
  knownPlayer(
    @Param('code', new ZodValidationPipe(tournamentCodeSchema)) code: string,
    @Param('licence', new ZodValidationPipe(licenceSchema)) licence: string,
  ) {
    return this.registration.knownPlayer(code, licence)
  }

  /** Inscription d'une paire, sans compte ; 10 envois par minute et par IP au plus. */
  @Post('events/:eventId/registrations')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse(onlineRegistrationResultSchema, 201)
  register(
    @Param('eventId') eventId: string,
    @ZodBody(onlineRegistrationSchema) body: z.infer<typeof onlineRegistrationSchema>,
    @UiLocale() locale: Locale,
  ) {
    return this.registration.register(eventId, body, locale)
  }

  /** Inscription vue depuis le lien de gestion envoyé par e-mail. */
  @Get('registrations/:token')
  @ZodResponse(managedRegistrationSchema)
  managed(@Param('token') token: string) {
    return this.registration.managed(token)
  }

  @Put('registrations/:token')
  @ZodResponse(managedRegistrationSchema)
  updateManaged(
    @Param('token') token: string,
    @ZodBody(updateManagedRegistrationSchema) body: z.infer<typeof updateManagedRegistrationSchema>,
  ) {
    return this.registration.update(token, body)
  }

  @Post('registrations/:token/confirm')
  @ZodResponse(managedRegistrationSchema, 201)
  confirmManaged(@Param('token') token: string) {
    return this.registration.confirm(token)
  }

  @Post('registrations/:token/withdraw')
  @ZodResponse(managedRegistrationSchema, 201)
  withdrawManaged(@Param('token') token: string) {
    return this.registration.withdraw(token)
  }

  /** Tournoi reporté : la paire confirme la nouvelle date. */
  @Post('registrations/:token/postpone/confirm')
  @ZodResponse(managedRegistrationSchema, 201)
  confirmPostponed(@Param('token') token: string) {
    return this.registration.confirmPostponed(token)
  }

  /** Tournoi reporté : ce joueur confirme la nouvelle date, ou désiste sa paire (remboursée). */
  @Post('shares/:payToken/postpone')
  @ZodResponse(sharePageSchema, 201)
  answerPostponed(
    @Param('payToken') payToken: string,
    @ZodBody(postponeAnswerSchema) body: z.infer<typeof postponeAnswerSchema>,
  ) {
    return this.registration.answerPostponed(payToken, body.keep)
  }

  /** Lien de paiement d'un joueur (paiement par joueur) : sa part et celle du partenaire. */
  @Get('shares/:payToken')
  @ZodResponse(sharePageSchema)
  sharePage(@Param('payToken') payToken: string) {
    return this.registration.sharePage(payToken)
  }

  /** Paiement en ligne de sa part, ou des deux parts. */
  @Post('shares/:payToken/checkout')
  @ZodResponse(redirectUrlSchema, 201)
  shareCheckout(
    @Param('payToken') payToken: string,
    @ZodBody(shareCheckoutSchema) body: z.infer<typeof shareCheckoutSchema>,
  ) {
    return this.registration.shareCheckout(payToken, body.both)
  }

  /** Retour de Stripe : le paiement est validé tout de suite, sans attendre le webhook. */
  @Post('checkout/confirm')
  @HttpCode(204)
  async confirmCheckout(
    @ZodBody(confirmCheckoutSchema) body: z.infer<typeof confirmCheckoutSchema>,
  ) {
    await this.registration.confirmCheckout(body.token, body.sessionId)
  }
}
