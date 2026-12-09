import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { type MatchFormatCode, validateScore } from '@padelja/fft-rules'
import type { setMatchScoreSchema } from '@padelja/shared'
import type { z } from 'zod'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { BracketsService } from './brackets.service'

/** Score final d'un match (poule ou tableau) : contrôle FFT, journal, concurrence, progression. */
@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brackets: BracketsService,
  ) {}

  private async find(tournamentId: string, matchId: string) {
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, stage: { event: { tournamentId } } },
      include: { stage: { include: { event: true } } },
    })
    if (!match) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Match introuvable' })
    return match
  }

  async setScore(
    tournamentId: string,
    matchId: string,
    userId: string,
    input: z.infer<typeof setMatchScoreSchema>,
  ) {
    const match = await this.find(tournamentId, matchId)
    const replay = await this.prisma.matchEvent.findUnique({
      where: { operationId: input.operationId },
    })
    if (replay) return this.dto(await this.find(tournamentId, matchId))
    if (input.version !== match.version)
      throw new ConflictException({
        code: 'VERSION_CONFLICT',
        message: 'Le match a été modifié entre-temps : recharge-le',
      })
    if (!match.teamAId || !match.teamBId)
      throw new ConflictException({
        code: 'NOT_READY',
        message: 'Les deux paires ne sont pas encore connues',
      })
    const check = validateScore(match.stage.event.matchFormat as MatchFormatCode, input.score)
    if (!check.ok)
      throw new UnprocessableEntityException({ code: 'INVALID_SCORE', message: check.error })
    const winnerId = check.winner === 'a' ? match.teamAId : match.teamBId
    const correction = match.status === 'FINISHED'
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.match.updateMany({
        where: { id: matchId, version: match.version },
        data: {
          score: input.score as Prisma.InputJsonValue,
          winnerId,
          status: 'FINISHED',
          finishedAt: correction ? match.finishedAt : new Date(),
          version: { increment: 1 },
        },
      })
      if (!count)
        throw new ConflictException({
          code: 'VERSION_CONFLICT',
          message: 'Le match a été modifié entre-temps : recharge-le',
        })
      await tx.matchEvent.create({
        data: {
          operationId: input.operationId,
          matchId,
          userId,
          type: correction ? 'SCORE_CORRECTED' : 'SCORE',
          payload: {
            before: { score: match.score, winnerId: match.winnerId, status: match.status },
            after: { score: input.score, winnerId, status: 'FINISHED' },
          } as Prisma.InputJsonValue,
        },
      })
      if (match.stage.type !== 'POOL') await this.brackets.propagate(tx, match.stageId)
    })
    return this.dto(await this.find(tournamentId, matchId))
  }

  async events(tournamentId: string, matchId: string) {
    await this.find(tournamentId, matchId)
    const rows = await this.prisma.matchEvent.findMany({
      where: { matchId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map((e) => ({
      id: e.id,
      type: e.type,
      payload: e.payload,
      userName: e.user ? e.user.name || e.user.email : null,
      createdAt: e.createdAt.toISOString(),
    }))
  }

  private dto(m: Awaited<ReturnType<MatchesService['find']>>) {
    return {
      id: m.id,
      stageId: m.stageId,
      round: m.round,
      order: m.order,
      teamAId: m.teamAId,
      teamBId: m.teamBId,
      courtId: m.courtId,
      status: m.status,
      score: (m.score as { a: number; b: number }[] | null) ?? null,
      winnerId: m.winnerId,
      version: m.version,
    }
  }
}
