import { Module } from '@nestjs/common'
import { LeaguesController, PublicLeaguesController } from './leagues.controller'
import { LeaguesService } from './leagues.service'

@Module({ controllers: [LeaguesController, PublicLeaguesController], providers: [LeaguesService] })
export class LeaguesModule {}
