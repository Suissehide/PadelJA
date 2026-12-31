import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import { CancellationModule } from '../cancellation/cancellation.module'
import { ClubsModule } from '../clubs/clubs.module'
import { loadEnv } from '../config/env'
import { DrawsModule } from '../draws/draws.module'
import { PaymentsModule } from '../payments/payments.module'
import { RegistrationsModule } from '../registrations/registrations.module'
import { TournamentsModule } from '../tournaments/tournaments.module'
import { ApiV1Controller } from './api-v1.controller'
import { PublicController } from './public.controller'
import { PublicService } from './public.service'
import { RegistrationService } from './registration.service'

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: loadEnv().PUBLIC_RATE_LIMIT }],
      errorMessage: 'Trop de requêtes, réessaie dans une minute',
    }),
    TournamentsModule,
    DrawsModule,
    RegistrationsModule,
    PaymentsModule,
    CancellationModule,
    ClubsModule,
  ],
  controllers: [PublicController, ApiV1Controller],
  providers: [PublicService, RegistrationService],
})
export class PublicModule {}
