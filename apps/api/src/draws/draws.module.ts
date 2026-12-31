import { Module } from '@nestjs/common'
import { BallsService } from './balls.service'
import {
  BracketsController,
  DrawProofController,
  FftRulesController,
  MatchesController,
} from './brackets.controller'
import { BracketsService } from './brackets.service'
import { ConvocationsController, MatchCallsController } from './convocations.controller'
import { ConvocationsService } from './convocations.service'
import { DrawMovesService } from './draw-moves.service'
import { MatchesService } from './matches.service'
import { PodiumService } from './podium.service'
import { PoolsController } from './pools.controller'
import { PoolsService } from './pools.service'
import { RankingController } from './ranking.controller'
import { RankingService } from './ranking.service'
import { ReportController } from './report.controller'
import { ReportService } from './report.service'
import { ResultsService } from './results.service'
import { ScheduleController } from './schedule.controller'
import { ScheduleService } from './schedule.service'
import { PlayerScoresController, ScoresController } from './scores.controller'
import { ScoresService } from './scores.service'

@Module({
  controllers: [
    PoolsController,
    BracketsController,
    DrawProofController,
    FftRulesController,
    MatchesController,
    RankingController,
    ScheduleController,
    ConvocationsController,
    MatchCallsController,
    ScoresController,
    PlayerScoresController,
    ReportController,
  ],
  providers: [
    PoolsService,
    BracketsService,
    DrawMovesService,
    BallsService,
    MatchesService,
    ResultsService,
    RankingService,
    ScheduleService,
    ConvocationsService,
    ScoresService,
    ReportService,
    PodiumService,
  ],
  exports: [
    RankingService,
    ResultsService,
    ConvocationsService,
    ScheduleService,
    BracketsService,
    PoolsService,
    PodiumService,
  ],
})
export class DrawsModule {}
