import type { Middleware } from 'openapi-fetch'
import { tr } from '@/lib/i18n'
import { kv } from './kv'

/**
 * Hors ligne (PJA-43). Les lectures réussies sont gardées sur l'appareil et resservies sans réseau ;
 * les saisies du jour J (lancement, score, forfait, pointage) partent dans une file rejouée dans l'ordre
 * au retour du réseau. Chaque opération porte un UUID : l'API ignore un rejeu, donc jamais de doublon.
 */
// ponytail: pas de progression des tableaux hors ligne (fft-rules côté client) : les écrans montrent l'état en cache, le tableau avance à la synchro

type Op = { id: string; url: string; method: string; body: string; label: string }
export type Conflict = { label: string; message: string }
export type OfflineState = { online: boolean; pending: number; conflicts: Conflict[] }

const QUEUE = 'padelja_ops'
const CACHE = 'padelja_cache:'
let queue: Op[] = []
let state: OfflineState = { online: true, pending: 0, conflicts: [] }
const listeners = new Set<(s: OfflineState) => void>()
const ready = kv.get(QUEUE).then((raw) => {
  queue = raw ? (JSON.parse(raw) as Op[]) : []
  set({ pending: queue.length })
})

function set(patch: Partial<OfflineState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l(state)
}
export const subscribe = (l: (s: OfflineState) => void) => {
  listeners.add(l)
  l(state)
  return () => listeners.delete(l)
}
export const dismissConflicts = () => set({ conflicts: [] })
const save = () => {
  set({ pending: queue.length })
  return kv.set(QUEUE, JSON.stringify(queue))
}

/** Saisies qui peuvent attendre le réseau : actions sur un match et pointage. */
const QUEUABLE =
  /\/tournaments\/[^/]+\/(matches\/[^/]+\/\w+|convocations\/check-in|payments\/on-site|events\/[^/]+\/draw\/(forfeit|move|undo))$/
const LABEL: Record<string, string> = {
  get score() {
    return tr('ja.score')
  },
  get move() {
    return tr('offline.placementDansTableau')
  },
  get undo() {
    return tr('offline.annulationPlacement')
  },
  get start() {
    return tr('offline.lancement')
  },
  get walkover() {
    return tr('ja.forfait')
  },
  get reset() {
    return tr('offline.annulation')
  },
  get 'check-in'() {
    return tr('ja.pointage')
  },
  get 'on-site'() {
    return tr('offline.encaissement')
  },
  get forfeit() {
    return tr('ja.forfait')
  },
}

/**
 * Deux actions hors ligne sur le même match : la seconde partirait avec une version périmée (la première
 * l'incrémente côté serveur). On la décale d'autant pour qu'elle passe à la suite.
 */
export function chainVersion(ops: { url: string; body: string }[], url: string, body: string) {
  const match = /\/matches\/([^/]+)\//.exec(url)?.[1]
  const parsed = JSON.parse(body) as { version?: number }
  if (!match || parsed.version === undefined) return body
  const before = ops.filter((o) => o.url.includes(`/matches/${match}/`)).length
  return JSON.stringify({ ...parsed, version: parsed.version + before })
}

let flushing = false
/** Rejoue la file dans l'ordre ; s'arrête au premier échec réseau. Un refus de l'API devient un conflit montré au JAP. */
export async function flush() {
  await ready
  if (flushing || !queue.length) return
  flushing = true
  try {
    while (queue.length) {
      const op = queue[0] as Op
      let res: Response
      try {
        res = await fetch(op.url, {
          method: op.method,
          body: op.body,
          headers: await headersFor(),
          credentials: 'include',
        })
      } catch {
        set({ online: false })
        return
      }
      set({ online: true })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string }
        set({
          conflicts: [
            ...state.conflicts,
            {
              label: op.label,
              message: err.message ?? tr('offline.refuse', { status: res.status }),
            },
          ],
        })
      }
      queue.shift()
      await save()
    }
  } finally {
    flushing = false
  }
}

/** Corps des requêtes en cours : `fetch` l'a déjà lu quand l'échec réseau arrive. */
const bodies = new WeakMap<Request, string>()

/** Réponse d'une saisie mise en file (pas encore envoyée). */
export const isQueued = (data: unknown) => !!data && typeof data === 'object' && 'queued' in data

let headersFor: () => Promise<Record<string, string>> = async () => ({})

/** Branche le hors ligne sur le client d'API. `headers` : en-têtes d'auth à rejouer avec la file. */
export function offlineMiddleware(headers: () => Promise<Record<string, string>>): Middleware {
  // x-sent-at : horloge de l'appareil à l'envoi réel, pour recaler les heures saisies hors ligne (PJA-89)
  headersFor = async () => ({
    'content-type': 'application/json',
    'x-sent-at': new Date().toISOString(),
    ...(await headers()),
  })
  return {
    async onRequest({ request }) {
      if (request.method !== 'GET') bodies.set(request, await request.clone().text())
    },
    async onResponse({ request, response }) {
      if (!state.online) set({ online: true })
      if (request.method === 'GET' && response.ok)
        kv.set(CACHE + request.url, await response.clone().text())
      if (queue.length) void flush()
      // Rien à renvoyer : sur Android, la réponse d'expo/fetch n'est pas une instance de Response et
      // openapi-fetch rejette tout retour qui n'en est pas une (trouvé par le parcours Maestro, PJA-47).
    },
    async onError({ request }) {
      set({ online: false })
      if (request.method === 'GET') {
        const cached = await kv.get(CACHE + request.url)
        if (cached) return new Response(cached, { headers: { 'content-type': 'application/json' } })
        return
      }
      if (!QUEUABLE.test(new URL(request.url).pathname)) return
      await ready
      const body = chainVersion(queue, request.url, bodies.get(request) ?? '{}')
      const action = request.url.split('/').at(-1) ?? ''
      queue.push({
        id: String(Date.now()),
        url: request.url,
        method: request.method,
        body,
        label: LABEL[action] ?? tr('offline.action'),
      })
      await save()
      // 202 : acceptée, envoyée plus tard ; les écrans rechargent depuis le cache
      return new Response(JSON.stringify({ queued: true }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      })
    },
  }
}
