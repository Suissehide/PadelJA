import { Module } from '@nestjs/common'
import { ClubStatsService } from './club-stats.service'
import { ClubsController, OrganizationsController, PublicClubController } from './clubs.controller'
import { ClubsService } from './clubs.service'
import { InvitationsController, RefereesController } from './invitations.controller'
import { OrganizationsService } from './organizations.service'

@Module({
  controllers: [
    ClubsController,
    OrganizationsController,
    PublicClubController,
    InvitationsController,
    RefereesController,
  ],
  providers: [ClubsService, ClubStatsService, OrganizationsService],
  exports: [ClubStatsService],
})
export class ClubsModule {}
