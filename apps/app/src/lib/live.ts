import { LIVE, type LiveEvent, type WatchAck } from '@padelja/shared'
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { io } from 'socket.io-client'
import { API_URL, authHeaders } from './auth'
import { devUserId } from './devUser'

/**
 * Suit le temps réel d'un tournoi (canal JA ou public) et appelle `onChange` à chaque événement.
 * Reconnexion automatique (délai croissant, Socket.IO) ; au retour, les événements manqués sont rattrapés,
 * ou `onChange` est appelé une fois pour tout recharger si le serveur ne les a plus. Rechargement aussi au réveil.
 */
export function useLive(
  tournamentId: string | undefined,
  channel: 'ja' | 'public',
  onChange: (event: LiveEvent | null) => void,
) {
  const handler = useRef(onChange)
  handler.current = onChange

  useEffect(() => {
    if (!tournamentId) return
    let seq: number | undefined
    let socket: ReturnType<typeof io> | null = null
    let closed = false
    Promise.all([authHeaders(), devUserId()]).then(([{ cookie }, devUser]) => {
      if (closed) return
      socket = io(API_URL, {
        auth: { ...(cookie && { cookie }), ...(devUser && { devUserId: devUser }) },
        withCredentials: true,
        transports: ['websocket'],
        reconnectionDelayMax: 10_000,
      })
      socket.on('connect', async () => {
        // Socket fermée avant la réponse (page quittée) : pas d'accusé, rien à faire
        const ack = (await socket
          ?.emitWithAck(LIVE.WATCH, { tournamentId, channel, since: seq })
          .catch(() => null)) as WatchAck | null
        if (!ack?.ok) return
        if (seq !== undefined && (ack.reset || ack.missed.length))
          handler.current(ack.missed.at(-1) ?? null)
        seq = ack.missed.at(-1)?.seq ?? (ack.reset || seq === undefined ? ack.seq : seq)
      })
      socket.on(LIVE.EVENT, (event: LiveEvent) => {
        seq = event.seq
        handler.current(event)
      })
    })
    // Téléphone sorti de veille : la connexion a pu tomber sans qu'on le sache
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') handler.current(null)
    })
    return () => {
      closed = true
      sub.remove()
      socket?.close()
    }
  }, [tournamentId, channel])
}
