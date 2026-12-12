import { Module } from '@nestjs/common'
import { PaymentsModule } from '../payments/payments.module'
import { TournamentsModule } from '../tournaments/tournaments.module'
import { ClubTrashController, TournamentTrashController } from './trash.controller'
import { TrashService } from './trash.service'

@Module({
  imports: [PaymentsModule, TournamentsModule],
  controllers: [ClubTrashController, TournamentTrashController],
  providers: [TrashService],
})
export class TrashModule {}
