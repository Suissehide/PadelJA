import { Module } from '@nestjs/common'
import { CancellationModule } from '../cancellation/cancellation.module'
import { TournamentsModule } from '../tournaments/tournaments.module'
import { ClubTrashController, TournamentTrashController } from './trash.controller'
import { TrashService } from './trash.service'

@Module({
  imports: [CancellationModule, TournamentsModule],
  controllers: [ClubTrashController, TournamentTrashController],
  providers: [TrashService],
})
export class TrashModule {}
