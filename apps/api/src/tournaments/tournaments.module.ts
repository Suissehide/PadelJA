import { Module } from '@nestjs/common'
import { DrawsModule } from '../draws/draws.module'
import { SharesService } from '../registrations/shares.service'
import { PurgeService } from './purge.service'
import {
  ClubTournamentsController,
  MyTournamentsController,
  TournamentsController,
} from './tournaments.controller'
import { TournamentsService } from './tournaments.service'

@Module({
  imports: [DrawsModule],
  controllers: [MyTournamentsController, ClubTournamentsController, TournamentsController],
  providers: [TournamentsService, PurgeService, SharesService],
  exports: [TournamentsService],
})
export class TournamentsModule {}
