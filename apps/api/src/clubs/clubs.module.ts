import { Module } from '@nestjs/common'
import { ClubStatsService } from './club-stats.service'
import { ClubsController, PublicClubController } from './clubs.controller'
import { ClubsService } from './clubs.service'
import { InvitationsController, RefereesController } from './invitations.controller'

@Module({
  controllers: [ClubsController, PublicClubController, InvitationsController, RefereesController],
  providers: [ClubsService, ClubStatsService],
  exports: [ClubStatsService],
})
export class ClubsModule {}
