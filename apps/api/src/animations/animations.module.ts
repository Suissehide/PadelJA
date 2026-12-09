import { Module } from '@nestjs/common'
import { AnimationsController, PublicAnimationsController } from './animations.controller'
import { AnimationsService } from './animations.service'

@Module({
  controllers: [AnimationsController, PublicAnimationsController],
  providers: [AnimationsService],
})
export class AnimationsModule {}
