import { Module } from '@nestjs/common'
import { TenupService } from './tenup.service'

@Module({ providers: [TenupService], exports: [TenupService] })
export class TenupModule {}
