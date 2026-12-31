import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { isMatchFormat, validateScore } from '@padelja/fft-rules'
import type { MatchScore } from '@padelja/shared'
import QRCode from 'qrcode'
import { loadEnv } from '../config/env'
import type { Prisma } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'
import { formatOf } from './match-formats'
import { MatchesService } from './matches.service'
import { ScheduleService } from './schedule.service'

/** Durée de validité d'un QR : une journée de tournoi, le match reste la vraie borne. */
const VALID_HOURS = 14
const OPEN = ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS']
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Saisie du score par les joueurs (PJA-62) : un QR par match porte un jeton signé (match + échéance).
 * Une paire saisit, l'autre confirme le même score : il est validé comme une saisie du JAP.
 * Deux scores différents : désaccord signalé au JAP, qui tranche depuis l'app.
 */
@Injectable()
export class ScoresService {
  private readonly secret = loadEnv().BETTER_AUTH_SECRET ?? 'padelja-dev-qr'
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ScheduleService,
    private readonly matches: MatchesService,
    private readonly live: LiveGateway,
  ) {}

  private sign(payload: string) {
    return createHmac('sha256', this.secret).update(payload).digest('base64url').slice(0, 22)
  }

  token(matchId: string, now = Date.now()) {
    const exp = Math.floor(now / 1000) + VALID_HOURS * 3600
    return `${matchId}.${exp}.${this.sign(`${matchId}.${exp}`)}`
  }

  /** Jeton valide et non échu, sinon refus (autre match, falsifié, expiré). */
  private matchIdOf(token: string) {
    const [matchId, exp, sig] = token.split('.')
    const expected = this.sign(`${matchId}.${exp}`)
    const ok =
      !!matchId &&
      !!sig &&
      sig.length === expected.length &&
      timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    if (!ok) throw new ForbiddenException({ code: 'BAD_TOKEN', message: 'QR invalide' })
    if (Number(exp) * 1000 < Date.now())
      throw new ForbiddenException({ code: 'EXPIRED', message: 'QR expiré : demande au JAP' })
    return matchId
  }

  /** Feuilles de match d'une épreuve : chaque match à jouer avec son QR (PNG) pour l'impression. */
  async sheets(tournamentId: string, eventId: string) {
    const view = await this.schedule.view(tournamentId, true)
    const courts = new Map(view.courts.map((c) => [c.id, c.name]))
    const todo = view.matches.filter(
      (m) => m.eventId === eventId && m.teamAId && m.teamBId && OPEN.includes(m.status),
    )
    return Promise.all(
      todo.map(async (m) => {
        const url = `${this.appUrl}/score/${this.token(m.id)}`
        return {
          matchId: m.id,
          label: m.label,
          eventLabel: m.eventLabel,
          teamA: m.teamA ?? '',
          teamB: m.teamB ?? '',
          court: m.courtId ? (courts.get(m.courtId) ?? null) : null,
          scheduledAt: m.scheduledAt,
          url,
          qr: await QRCode.toDataURL(url, { margin: 1, width: 240 }),
        }
      }),
    )
  }

  /** Page de saisie ouverte depuis le QR. */
  async read(token: string) {
    const matchId = this.matchIdOf(token)
    const m = await this.prisma.match.findUniqueOrThrow({
      where: { id: matchId },
      include: { stage: { include: { event: { include: { tournament: true } } } } },
    })
    const view = await this.schedule.view(m.stage.event.tournamentId, true)
    const v = view.matches.find((x) => x.id === matchId)
    return {
      tournament: m.stage.event.tournament.name,
      eventLabel: v?.eventLabel ?? '',
      label: v?.label ?? '',
      teamA: v?.teamA ?? '',
      teamB: v?.teamB ?? '',
      format: formatOf(m, m.stage.event),
      status: m.status,
      score: (m.score as MatchScore | null) ?? null,
      proposedScore: (m.proposedScore as MatchScore | null) ?? null,
      proposedBy: (m.proposedBy as 'A' | 'B' | null) ?? null,
      dispute: m.scoreDispute,
    }
  }

  /** Saisie d'une paire : en attente, validée (l'autre paire avait saisi la même chose) ou désaccord. */
  async propose(token: string, side: 'A' | 'B', score: MatchScore) {
    const matchId = this.matchIdOf(token)
    const m = await this.prisma.match.findUniqueOrThrow({
      where: { id: matchId },
      include: { stage: { include: { event: true } } },
    })
    const { tournamentId } = m.stage.event
    const matchFormat = formatOf(m, m.stage.event)
    if (!OPEN.includes(m.status) || !m.teamAId || !m.teamBId)
      throw new ConflictException({ code: 'CLOSED', message: 'Ce match n’attend plus de score' })
    if (isMatchFormat(matchFormat)) {
      const check = validateScore(matchFormat, score)
      if (!check.ok)
        throw new UnprocessableEntityException({ code: 'INVALID_SCORE', message: check.error })
    }
    if (m.proposedBy && m.proposedBy !== side && same(m.proposedScore, score)) {
      await this.matches.setScore(tournamentId, matchId, null, {
        score,
        version: m.version,
        operationId: `qr-${matchId}-${m.version}`,
      })
      return { status: 'VALIDATED' as const }
    }
    const dispute = !!m.proposedBy && m.proposedBy !== side
    await this.prisma.match.update({
      where: { id: matchId },
      data: {
        proposedScore: score as Prisma.InputJsonValue,
        proposedBy: side,
        scoreDispute: dispute,
      },
    })
    await this.prisma.tournamentLog.create({
      data: {
        tournamentId,
        action: dispute ? 'score.disputed' : 'score.proposed',
        details: { matchId, side, score: score as Prisma.InputJsonValue },
      },
    })
    this.live.publish(tournamentId, 'match.score', matchId, true)
    return { status: dispute ? ('DISPUTED' as const) : ('PENDING' as const) }
  }

  /** Saisies des joueurs à confirmer par le JAP (désaccords en tête). */
  async pending(tournamentId: string) {
    const rows = await this.prisma.match.findMany({
      where: {
        proposedBy: { not: null },
        status: { in: ['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'] },
        stage: { event: { tournamentId } },
      },
      orderBy: [{ scoreDispute: 'desc' }, { updatedAt: 'asc' }],
    })
    if (!rows.length) return []
    const view = await this.schedule.view(tournamentId)
    return rows.map((m) => {
      const v = view.matches.find((x) => x.id === m.id)
      return {
        matchId: m.id,
        version: m.version,
        label: `${v?.eventLabel ?? ''} · ${v?.label ?? ''}`,
        teamA: v?.teamA ?? '',
        teamB: v?.teamB ?? '',
        score: m.proposedScore as MatchScore,
        proposedBy: m.proposedBy as 'A' | 'B',
        dispute: m.scoreDispute,
      }
    })
  }
}
