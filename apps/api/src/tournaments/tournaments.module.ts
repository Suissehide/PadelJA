import { Module } from '@nestjs/common'
import {
  ClubTournamentsController,
  MyTournamentsController,
  TournamentsController,
} from './tournaments.controller'
import { TournamentsService } from './tournaments.service'

@Module({
  controllers: [MyTournamentsController, ClubTournamentsController, TournamentsController],
  providers: [TournamentsService],
  exports: [TournamentsService],
})
export class TournamentsModule {}
