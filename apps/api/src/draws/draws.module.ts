import { Module } from '@nestjs/common'
import { BracketsController, MatchesController } from './brackets.controller'
import { BracketsService } from './brackets.service'
import { MatchesService } from './matches.service'
import { PoolsController } from './pools.controller'
import { PoolsService } from './pools.service'

@Module({
  controllers: [PoolsController, BracketsController, MatchesController],
  providers: [PoolsService, BracketsService, MatchesService],
})
export class DrawsModule {}
