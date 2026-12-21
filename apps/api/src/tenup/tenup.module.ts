import { Module } from '@nestjs/common'
import { TenupController, TenupPlatformController } from './tenup.controller'
import { TenupService } from './tenup.service'

@Module({
  controllers: [TenupController, TenupPlatformController],
  providers: [TenupService],
  exports: [TenupService],
})
export class TenupModule {}
