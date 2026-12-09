import { Module } from '@nestjs/common'
import { CalendarController, MeController } from './me.controller'
import { MeService } from './me.service'
import { PlayerService } from './player.service'

@Module({ controllers: [MeController, CalendarController], providers: [MeService, PlayerService] })
export class MeModule {}
