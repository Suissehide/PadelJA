import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiQuery, ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import {
  addSiteSchema,
  apiKeySchema,
  type CreateClubInput,
  type CreateCourtInput,
  type CreateHostedClubInput,
  type CreateInvitationInput,
  clubImportTemplatesSchema,
  clubMapSchema,
  clubPlayerSchema,
  clubRoleSchema,
  clubSchema,
  clubStatsSchema,
  clubToolsSchema,
  clubTvSchema,
  courtImpactQuerySchema,
  courtImpactSchema,
  courtSchema,
  createClubSchema,
  createCourtSchema,
  createHostedClubSchema,
  createInvitationSchema,
  createOrganizationSchema,
  handoverSchema,
  invitationSchema,
  type MemberRolesInput,
  memberRolesSchema,
  memberSchema,
  monthlyReportSchema,
  myClubSchema,
  networkSchema,
  organizationSchema,
  publicBrandSchema,
  publicClubSchema,
  type SaveClubMap,
  saveClubMapSchema,
  type TvConfig,
  tvConfigSchema,
  type UpdateClubInput,
  type UpdateCourtInput,
  updateClubSchema,
  updateCourtSchema,
} from '@padelja/shared'
import { z } from 'zod'
import { ClubRoles, CurrentUser, Public } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodQuery, ZodResponse } from '../common/zod'
import { ClubStatsService } from './club-stats.service'
import { ClubsService } from './clubs.service'
import { HostedClubsService } from './hosted-clubs.service'
import { MonthlyReportService } from './monthly-report.service'
import { OrganizationsService } from './organizations.service'

/** Clubs, pistes, membres et invitations. L'adjoint lit tout, ne modifie rien. */
@ApiTags('clubs')
@Controller('clubs')
export class ClubsController {
  constructor(
    private readonly clubs: ClubsService,
    private readonly statsService: ClubStatsService,
    private readonly monthly: MonthlyReportService,
    private readonly hosted: HostedClubsService,
  ) {}

  /** Espace club (PJA-72) : calendrier, remplissage, encaissements, joueurs fidèles. */
  @Get(':clubId/stats')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubStatsSchema)
  stats(@Param('clubId') clubId: string) {
    return this.statsService.stats(clubId)
  }

  /** Bilan mensuel (PJA-107) : celui envoyé le 1er, consultable et imprimable pour n'importe quel mois. */
  @Get(':clubId/monthly-report')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(monthlyReportSchema)
  @ApiQuery({ name: 'month', required: false })
  monthlyReport(@Param('clubId') clubId: string, @Query('month') month?: string) {
    const last = new Date()
    last.setUTCDate(1)
    last.setUTCMonth(last.getUTCMonth() - 1)
    return this.monthly.report(
      clubId,
      /^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')
        ? (month as string)
        : last.toISOString().slice(0, 7),
    )
  }

  /** Import générique (PJA-112) : correspondances de colonnes mémorisées pour le club. */
  @Get(':clubId/import-templates')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubImportTemplatesSchema)
  async importTemplates(@Param('clubId') clubId: string) {
    return clubImportTemplatesSchema.catch([]).parse(await this.clubs.importTemplates(clubId))
  }

  @Put(':clubId/import-templates')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubImportTemplatesSchema)
  saveImportTemplates(
    @Param('clubId') clubId: string,
    @ZodBody(clubImportTemplatesSchema) body: z.infer<typeof clubImportTemplatesSchema>,
  ) {
    return this.clubs.saveImportTemplates(clubId, body)
  }

  /** Base joueurs du club (PJA-112) : rapprochement des imports sans licence. Jamais d'annuaire national. */
  @Get(':clubId/players')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(z.array(clubPlayerSchema))
  players(@Param('clubId') clubId: string) {
    return this.clubs.players(clubId)
  }

  /** Mes clubs et mes rôles (sélecteur de club). */
  @Get()
  @ZodResponse(z.array(myClubSchema))
  mine(@CurrentUser() user: AuthUser) {
    return this.clubs.mine(user.id)
  }

  @Post()
  @ZodResponse(myClubSchema, 201)
  create(@CurrentUser() user: AuthUser, @ZodBody(createClubSchema) body: CreateClubInput) {
    return this.clubs.create(user, body)
  }

  /** JA sans club (PJA-134) : club pas encore sur Padel JA, tenu par le JA, avec ses pistes. */
  @Post('hosted')
  @ZodResponse(myClubSchema, 201)
  createHosted(
    @CurrentUser() user: AuthUser,
    @ZodBody(createHostedClubSchema) body: CreateHostedClubInput,
  ) {
    return this.hosted.create(user, body)
  }

  /** Propose au vrai club, par e-mail, de reprendre son club provisoire et ses tournois. */
  @Post(':clubId/handover')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(invitationSchema, 201)
  handover(
    @Param('clubId') clubId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(handoverSchema) body: z.infer<typeof handoverSchema>,
  ) {
    return this.hosted.propose(clubId, user, body.email)
  }

  @Get(':clubId')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(clubSchema)
  get(@Param('clubId') clubId: string) {
    return this.clubs.get(clubId)
  }

  /** Réservé à l'admin ; sur un club provisoire, le JA corrige le nom, la ville et l'adresse. */
  @Patch(':clubId')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubSchema)
  update(
    @Param('clubId') clubId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(updateClubSchema) body: UpdateClubInput,
  ) {
    return this.clubs.update(clubId, user, body)
  }

  /** Clé de l'API publique (Club Pro, PJA-73), montrée une seule fois ; en générer une révoque la précédente. */
  @Post(':clubId/api-key')
  @ClubRoles('ADMIN')
  @ZodResponse(apiKeySchema, 201)
  apiKey(@Param('clubId') clubId: string) {
    return this.statsService.newApiKey(clubId)
  }

  /** Mode TV Club Pro : canaux (URL /tv/<code>?canal=<id>) et sponsors en rotation. */
  @Get(':clubId/tv')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubTvSchema)
  tv(@Param('clubId') clubId: string) {
    return this.clubs.tv(clubId)
  }

  @Put(':clubId/tv')
  @ClubRoles('ADMIN')
  @ZodResponse(clubTvSchema)
  setTv(@Param('clubId') clubId: string, @ZodBody(tvConfigSchema) body: TvConfig) {
    return this.clubs.setTv(clubId, body)
  }

  @Get(':clubId/courts')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(z.array(courtSchema))
  courts(@Param('clubId') clubId: string) {
    return this.clubs.courts(clubId)
  }

  @Get(':clubId/map')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(clubMapSchema)
  map(@Param('clubId') clubId: string) {
    return this.clubs.map(clubId)
  }

  @Put(':clubId/map')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubMapSchema)
  saveMap(@Param('clubId') clubId: string, @ZodBody(saveClubMapSchema) body: SaveClubMap) {
    return this.clubs.saveMap(clubId, body)
  }

  @Post(':clubId/courts')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(courtSchema, 201)
  createCourt(@Param('clubId') clubId: string, @ZodBody(createCourtSchema) body: CreateCourtInput) {
    return this.clubs.createCourt(clubId, body)
  }

  @Patch(':clubId/courts/:courtId')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(courtSchema)
  updateCourt(
    @Param('clubId') clubId: string,
    @Param('courtId') courtId: string,
    @ZodBody(updateCourtSchema) body: UpdateCourtInput,
  ) {
    return this.clubs.updateCourt(clubId, courtId, body)
  }

  @Get(':clubId/courts/:courtId/impact')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(courtImpactSchema)
  courtImpact(
    @Param('clubId') clubId: string,
    @Param('courtId') courtId: string,
    @ZodQuery(courtImpactQuerySchema) query: { until?: string },
  ) {
    return this.clubs.courtImpact(clubId, courtId, query.until)
  }

  @Get(':clubId/tools')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(clubToolsSchema)
  tools(@Param('clubId') clubId: string) {
    return this.clubs.tools(clubId)
  }

  @Delete(':clubId/courts/:courtId')
  @ClubRoles('ADMIN', 'JAP')
  @HttpCode(204)
  async deleteCourt(@Param('clubId') clubId: string, @Param('courtId') courtId: string) {
    await this.clubs.deleteCourt(clubId, courtId)
  }

  @Get(':clubId/members')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(z.array(memberSchema))
  members(@Param('clubId') clubId: string) {
    return this.clubs.members(clubId)
  }

  /** Rôles d'un membre : l'API applique les règles d'« Équipe et rôles » (voir checkTeamChange). */
  @Put(':clubId/members/:userId')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(z.array(memberSchema))
  setMemberRoles(
    @Param('clubId') clubId: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(memberRolesSchema) body: MemberRolesInput,
  ) {
    return this.clubs.setMemberRoles(clubId, user, userId, body.roles)
  }

  /** Retire un membre du club, ou le quitter soi-même. */
  @Delete(':clubId/members/:userId')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(z.array(memberSchema))
  removeFromClub(
    @Param('clubId') clubId: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.clubs.setMemberRoles(clubId, user, userId, [])
  }

  @Delete(':clubId/members/:userId/:role')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @HttpCode(204)
  async removeMember(
    @Param('clubId') clubId: string,
    @Param('userId') userId: string,
    @Param('role') role: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.clubs.removeMember(clubId, user, userId, clubRoleSchema.parse(role))
  }

  /** Invitations en attente. */
  @Get(':clubId/invitations')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(z.array(invitationSchema))
  invitations(@Param('clubId') clubId: string) {
    return this.clubs.invitations(clubId)
  }

  @Post(':clubId/invitations')
  @ClubRoles('ADMIN', 'JAP')
  @ZodResponse(invitationSchema, 201)
  invite(
    @Param('clubId') clubId: string,
    @CurrentUser() user: AuthUser,
    @ZodBody(createInvitationSchema) body: CreateInvitationInput,
  ) {
    return this.clubs.invite(clubId, user, body)
  }

  @Delete(':clubId/invitations/:invitationId')
  @ClubRoles('ADMIN', 'JAP')
  @HttpCode(204)
  async revoke(
    @Param('clubId') clubId: string,
    @Param('invitationId') invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.clubs.revoke(clubId, user, invitationId)
  }
}

/** Page publique du club (PJA-72) : calendrier des tournois, accessible sans compte. */
@ApiTags('public')
@Public()
@UseGuards(ThrottlerGuard)
@Controller('public/clubs')
export class PublicClubController {
  constructor(
    private readonly statsService: ClubStatsService,
    private readonly clubs: ClubsService,
  ) {}

  /** Marque blanche (PJA-99) : club servi par un sous-domaine ou un domaine personnalisé. */
  @Get('brand')
  @ApiQuery({ name: 'host', required: true })
  @ZodResponse(publicBrandSchema)
  brand(@Query('host') host: string) {
    return this.clubs.brandByHost(String(host ?? ''))
  }

  @Get(':clubId')
  @ZodResponse(publicClubSchema)
  page(@Param('clubId') clubId: string) {
    return this.statsService.publicPage(clubId)
  }
}

/** Réseau de clubs (PJA-77), géré depuis le club principal. */
@ApiTags('clubs')
@Controller('clubs/:clubId/organization')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @ClubRoles('ADMIN')
  @ZodResponse(organizationSchema)
  view(@Param('clubId') clubId: string) {
    return this.organizations.view(clubId)
  }

  /** Réseau auquel appartient ce club (null s'il est indépendant). */
  @Get('network')
  @ClubRoles('ADMIN', 'JAP', 'ASSISTANT')
  @ZodResponse(networkSchema)
  network(@Param('clubId') clubId: string, @CurrentUser() user: AuthUser) {
    return this.organizations.networkOf(clubId, user.id)
  }

  @Post()
  @ClubRoles('ADMIN')
  @ZodResponse(organizationSchema, 201)
  create(
    @Param('clubId') clubId: string,
    @ZodBody(createOrganizationSchema) body: z.infer<typeof createOrganizationSchema>,
  ) {
    return this.organizations.create(clubId, body.name)
  }

  @Post('sites')
  @ClubRoles('ADMIN')
  @ZodResponse(organizationSchema, 201)
  addSite(
    @Param('clubId') clubId: string,
    @ZodBody(addSiteSchema) body: z.infer<typeof addSiteSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizations.addSite(clubId, user.id, body)
  }

  @Delete('sites/:siteId')
  @ClubRoles('ADMIN')
  @ZodResponse(organizationSchema)
  removeSite(@Param('clubId') clubId: string, @Param('siteId') siteId: string) {
    return this.organizations.removeSite(clubId, siteId)
  }
}
