import { Module } from '@nestjs/common'
import { BracketsController, MatchesController } from './brackets.controller'
import { BracketsService } from './brackets.service'
import { MatchesService } from './matches.service'
import { PoolsController } from './pools.controller'
import { PoolsService } from './pools.service'
import { RankingController } from './ranking.controller'
import { RankingService } from './ranking.service'

@Module({
  controllers: [PoolsController, BracketsController, MatchesController, RankingController],
  providers: [PoolsService, BracketsService, MatchesService, RankingService],
})
export class DrawsModule {}
