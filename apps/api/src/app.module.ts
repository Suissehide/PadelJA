import { Module } from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import { SentryModule } from '@sentry/nestjs/setup'
import { AnimationsModule } from './animations/animations.module'
import { AudienceModule } from './audience/audience.module'
import { AuditModule } from './audit/audit.module'
import { AuthModule } from './auth/auth.module'
import { BillingModule } from './billing/billing.module'
import { CancellationModule } from './cancellation/cancellation.module'
import { CircuitsModule } from './circuits/circuits.module'
import { ClubsModule } from './clubs/clubs.module'
import { HttpExceptionFilter } from './common/http-exception.filter'
import { DrawsModule } from './draws/draws.module'
import { EventsModule } from './events/events.module'
import { ExportsModule } from './exports/exports.module'
import { HealthModule } from './health/health.module'
import { ImportsModule } from './imports/imports.module'
import { JobsModule } from './jobs/jobs.module'
import { LeaguesModule } from './leagues/leagues.module'
import { LiveModule } from './live/live.module'
import { MailModule } from './mail/mail.module'
import { MatchesModule } from './matches/matches.module'
import { MeModule } from './me/me.module'
import { MessagesModule } from './messages/messages.module'
import { NotificationsModule } from './notifications/notifications.module'
import { PaymentsModule } from './payments/payments.module'
import { PhotosModule } from './photos/photos.module'
import { PlatformModule } from './platform/platform.module'
import { PrismaModule } from './prisma/prisma.module'
import { PublicModule } from './public/public.module'
import { PushModule } from './push/push.module'
import { RegistrationsModule } from './registrations/registrations.module'
import { ScheduleModule } from './schedule/schedule.module'
import { SeasonsModule } from './seasons/seasons.module'
import { SmsModule } from './sms/sms.module'
import { TeamsModule } from './teams/teams.module'
import { TenupModule } from './tenup/tenup.module'
import { TournamentsModule } from './tournaments/tournaments.module'
import { TrashModule } from './trash/trash.module'

@Module({
  imports: [
    SentryModule.forRoot(),
    PrismaModule,
    AnimationsModule,
    LeaguesModule,
    CircuitsModule,
    PhotosModule,
    AudienceModule,
    PlatformModule,
    MailModule,
    AuthModule,
    MeModule,
    HealthModule,
    ClubsModule,
    SeasonsModule,
    TournamentsModule,
    TrashModule,
    EventsModule,
    TeamsModule,
    RegistrationsModule,
    DrawsModule,
    MatchesModule,
    MessagesModule,
    ScheduleModule,
    ImportsModule,
    TenupModule,
    ExportsModule,
    PublicModule,
    PaymentsModule,
    CancellationModule,
    BillingModule,
    SmsModule,
    PushModule,
    NotificationsModule,
    LiveModule,
    JobsModule,
    AuditModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
