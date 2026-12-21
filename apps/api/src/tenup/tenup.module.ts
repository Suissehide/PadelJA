import { Module } from '@nestjs/common'
import { TenupController } from './tenup.controller'
import { TenupService } from './tenup.service'

@Module({ controllers: [TenupController], providers: [TenupService], exports: [TenupService] })
export class TenupModule {}
