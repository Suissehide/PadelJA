import { Module } from '@nestjs/common'
import { DrawsModule } from '../draws/draws.module'
import { CalendarController, ClubPlayerProfilesController, MeController } from './me.controller'
import { MeService } from './me.service'
import { PlayerService } from './player.service'
import { ProfileService } from './profile.service'

@Module({
  imports: [DrawsModule],
  controllers: [MeController, CalendarController, ClubPlayerProfilesController],
  providers: [MeService, PlayerService, ProfileService],
})
export class MeModule {}
