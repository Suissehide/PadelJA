import { Module } from '@nestjs/common'
import { PurgeService } from './purge.service'
import {
  ClubTournamentsController,
  MyTournamentsController,
  TournamentsController,
} from './tournaments.controller'
import { TournamentsService } from './tournaments.service'

@Module({
  controllers: [MyTournamentsController, ClubTournamentsController, TournamentsController],
  providers: [TournamentsService, PurgeService],
  exports: [TournamentsService],
})
export class TournamentsModule {}
