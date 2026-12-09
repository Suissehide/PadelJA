import { Module } from '@nestjs/common'
import { AudienceController, PublicAudienceController } from './audience.controller'
import { AudienceService } from './audience.service'

@Module({
  controllers: [PublicAudienceController, AudienceController],
  providers: [AudienceService],
})
export class AudienceModule {}
