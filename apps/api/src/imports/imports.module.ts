import { Module } from '@nestjs/common'
import { RegistrationsModule } from '../registrations/registrations.module'
import { ImportsController } from './imports.controller'
import { ImportsService } from './imports.service'

@Module({
  imports: [RegistrationsModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
