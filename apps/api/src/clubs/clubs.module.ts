import { Module } from '@nestjs/common'
import { ClubsController } from './clubs.controller'
import { ClubsService } from './clubs.service'
import { InvitationsController } from './invitations.controller'

@Module({ controllers: [ClubsController, InvitationsController], providers: [ClubsService] })
export class ClubsModule {}
