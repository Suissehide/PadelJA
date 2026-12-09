import { Injectable } from '@nestjs/common'
import {
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets'
import {
  LIVE,
  type LiveEvent,
  type LiveEventType,
  type WatchAck,
  watchSchema,
} from '@padelja/shared'
import type { Server, Socket } from 'socket.io'
import { AuthService } from '../auth/auth.service'
import type { AuthUser } from '../auth/auth.types'
import { canActOnTournament } from '../auth/permissions'
import { loadEnv } from '../config/env'
import { PrismaService } from '../prisma/prisma.service'

const room = (tournamentId: string, channel: 'ja' | 'public') =>
  `tournament:${tournamentId}:${channel}`
/** Événements gardés par tournoi pour le rattrapage (bien plus que 5 min de jour J). */
const KEEP = 1000

/**
 * Temps réel du tournoi : canal JA (arbitres du tournoi, session ou x-dev-user-id) et canal public (sans compte).
 * Les services appellent `publish` après leur commit ; les clients rechargent ce qui a changé.
 */
// ponytail: séquence et mémoire de rattrapage en RAM, une seule instance d'API ; Redis (adaptateur + liste) si on en lance plusieurs
@Injectable()
@WebSocketGateway({ cors: { origin: loadEnv().CORS_ORIGINS, credentials: true } })
export class LiveGateway implements OnGatewayInit {
  @WebSocketServer() server!: Server
  private readonly log = new Map<string, LiveEvent[]>()
  private readonly seq = new Map<string, number>()

  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  /** Connexion ouverte à tous (canal public) ; l'utilisateur est résolu s'il envoie sa session. */
  afterInit(server: Server) {
    server.use(async (socket, next) => {
      const { cookie, devUserId } = socket.handshake.auth as Record<string, unknown>
      const headers = { ...socket.handshake.headers }
      if (typeof cookie === 'string') headers.cookie = cookie
      if (typeof devUserId === 'string') headers['x-dev-user-id'] = devUserId
      socket.data.user = await this.auth.resolveUser(headers).catch(() => null)
      next()
    })
  }

  @SubscribeMessage(LIVE.WATCH)
  async watch(client: Socket, payload: unknown): Promise<WatchAck> {
    const w = watchSchema.safeParse(payload)
    if (!w.success) return { ok: false }
    const { tournamentId, channel, since } = w.data
    if (channel === 'ja' && !(await this.isReferee(client.data.user, tournamentId)))
      return { ok: false }
    if (
      channel === 'public' &&
      !(await this.prisma.tournament.count({ where: { id: tournamentId } }))
    )
      return { ok: false }
    await client.join(room(tournamentId, channel))
    const seq = this.seq.get(tournamentId) ?? 0
    const kept = this.log.get(tournamentId) ?? []
    if (since === undefined) return { ok: true, seq, missed: [], reset: false }
    // Trou dans la mémoire (redémarrage de l'API, ou retard au-delà de KEEP) : le client recharge tout
    const first = kept[0]?.seq ?? seq + 1
    if (since > seq || since < first - 1) return { ok: true, seq, missed: [], reset: true }
    const missed = kept.filter((e) => e.seq > since && (channel === 'ja' || !e.ja))
    return { ok: true, seq, missed, reset: false }
  }

  @SubscribeMessage(LIVE.UNWATCH)
  async unwatch(client: Socket, payload: unknown) {
    const w = watchSchema.safeParse(payload)
    if (w.success) await client.leave(room(w.data.tournamentId, w.data.channel))
    return true
  }

  /** À appeler après le commit. `ja` : événement réservé aux arbitres (pointage, convocations). */
  publish(tournamentId: string, type: LiveEventType, matchId?: string, ja = false) {
    const seq = (this.seq.get(tournamentId) ?? 0) + 1
    this.seq.set(tournamentId, seq)
    const event: LiveEvent = {
      tournamentId,
      seq,
      type,
      at: new Date().toISOString(),
      ...(matchId && { matchId }),
      ...(ja && { ja }),
    }
    const kept = this.log.get(tournamentId) ?? []
    kept.push(event)
    if (kept.length > KEEP) kept.shift()
    this.log.set(tournamentId, kept)
    // Le serveur peut ne pas être prêt dans les tests unitaires de services
    if (!this.server) return
    this.server.to(room(tournamentId, 'ja')).emit(LIVE.EVENT, event)
    if (!ja) this.server.to(room(tournamentId, 'public')).emit(LIVE.EVENT, event)
  }

  /** Dernier numéro d'événement du tournoi : invalide les vues publiques gardées en cache. */
  current(tournamentId: string) {
    return this.seq.get(tournamentId) ?? 0
  }

  /** Adjoint retiré : il quitte le canal JA du tournoi tout de suite. */
  async kick(tournamentId: string, userId: string) {
    if (!this.server) return
    for (const s of await this.server.in(room(tournamentId, 'ja')).fetchSockets())
      if ((s.data.user as AuthUser | null)?.id === userId) s.leave(room(tournamentId, 'ja'))
  }

  private async isReferee(user: AuthUser | null, tournamentId: string) {
    if (!user) return false
    const t = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: { clubId: true, referees: { where: { userId: user.id }, select: { role: true } } },
    })
    if (!t) return false
    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, clubId: t.clubId },
      select: { role: true },
    })
    return canActOnTournament(
      ['ASSISTANT'],
      t.referees[0]?.role ?? null,
      memberships.map((m) => m.role),
    )
  }
}
