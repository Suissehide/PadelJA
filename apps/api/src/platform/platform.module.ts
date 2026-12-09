import { Module } from '@nestjs/common'
import { PlatformController, ReferentialController } from './platform.controller'
import { PlatformService } from './platform.service'

@Module({ controllers: [PlatformController, ReferentialController], providers: [PlatformService] })
export class PlatformModule {}
