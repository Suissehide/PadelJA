import { Module } from '@nestjs/common'
import { PaymentsModule } from '../payments/payments.module'
import { RegistrationsModule } from '../registrations/registrations.module'
import { CancellationController } from './cancellation.controller'
import { CancellationService } from './cancellation.service'
import { NoticesService } from './notices.service'

@Module({
  imports: [PaymentsModule, RegistrationsModule],
  controllers: [CancellationController],
  providers: [CancellationService, NoticesService],
  exports: [CancellationService],
})
export class CancellationModule {}
