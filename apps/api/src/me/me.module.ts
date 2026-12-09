import { Module } from '@nestjs/common'
import { DrawsModule } from '../draws/draws.module'
import { CalendarController, MeController } from './me.controller'
import { MeService } from './me.service'
import { PlayerService } from './player.service'

@Module({
  imports: [DrawsModule],
  controllers: [MeController, CalendarController],
  providers: [MeService, PlayerService],
})
export class MeModule {}
