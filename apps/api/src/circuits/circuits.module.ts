import { Module } from '@nestjs/common'
import { DrawsModule } from '../draws/draws.module'
import { CircuitsController, PublicCircuitsController } from './circuits.controller'
import { CircuitsService } from './circuits.service'

@Module({
  imports: [DrawsModule],
  controllers: [CircuitsController, PublicCircuitsController],
  providers: [CircuitsService],
})
export class CircuitsModule {}
