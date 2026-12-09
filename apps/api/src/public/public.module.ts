import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import { loadEnv } from '../config/env'
import { DrawsModule } from '../draws/draws.module'
import { TournamentsModule } from '../tournaments/tournaments.module'
import { PublicController } from './public.controller'

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: loadEnv().PUBLIC_RATE_LIMIT }],
      errorMessage: 'Trop de requêtes, réessaie dans une minute',
    }),
    TournamentsModule,
    DrawsModule,
  ],
  controllers: [PublicController],
})
export class PublicModule {}
