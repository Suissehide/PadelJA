import { Module } from '@nestjs/common'
import { RatesController } from './rates.controller'
import { RegistrationsController } from './registrations.controller'
import { RegistrationsService } from './registrations.service'
import { SharesService } from './shares.service'

@Module({
  controllers: [RegistrationsController, RatesController],
  providers: [RegistrationsService, SharesService],
  exports: [RegistrationsService, SharesService],
})
export class RegistrationsModule {}
