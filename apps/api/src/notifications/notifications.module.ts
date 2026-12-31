import { Global, Module } from '@nestjs/common'
import { MyNotificationsController, NotificationLogController } from './notifications.controller'
import { NotificationsService } from './notifications.service'

@Global()
@Module({
  controllers: [MyNotificationsController, NotificationLogController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
