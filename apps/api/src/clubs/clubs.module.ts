import { Module } from '@nestjs/common'
import { ClubsController } from './clubs.controller'
import { ClubsService } from './clubs.service'
import { InvitationsController, RefereesController } from './invitations.controller'

@Module({
  controllers: [ClubsController, InvitationsController, RefereesController],
  providers: [ClubsService],
})
export class ClubsModule {}
