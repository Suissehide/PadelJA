import { createApiClient } from '@padelja/api-client'
import { router } from 'expo-router'
import { eventFor, track } from './analytics'
import { API_URL, authHeaders } from './auth'
import { impersonation } from './impersonation'
import { offlineMiddleware } from './offline'

/** Dev : compte du seed utilisé comme connexion quand aucune session n'existe. */
const devUserId = process.env.EXPO_PUBLIC_DEV_USER_ID

export const api = createApiClient(API_URL)

api.use({
  async onRequest({ request }) {
    for (const [name, value] of Object.entries(await authHeaders()))
      request.headers.set(name, value)
    if (devUserId) request.headers.set('x-dev-user-id', devUserId)
    request.headers.set('x-sent-at', new Date().toISOString())
    const as = await impersonation()
    if (as) request.headers.set('x-impersonate', as.userId)
    return new Request(request, { credentials: 'include' })
  },
  async onResponse({ request, response }) {
    const name = response.ok && eventFor(request.method, request.url)
    if (name) track(name)
    if (response.status === 410 || response.status === 404)
      await openGone(request.method, request.url, response.clone())
  },
})
api.use(
  offlineMiddleware(async () => ({
    ...(await authHeaders()),
    ...(devUserId && { 'x-dev-user-id': devUserId }),
    ...(await impersonation().then((i) => i && { 'x-impersonate': i.userId })),
  })),
)

/** Message d'erreur de l'API (`{ code, message }`) ou repli lisible. */
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return 'Serveur injoignable'
}

let redirected = ''
/**
 * Lien d'un tournoi qui n'est plus là. Supprimé (410) : corbeille pour qui peut le restaurer, sinon la
 * page de l'adjoint. Inexistant (404 en lecture) : page « tournoi introuvable » avec retour aux tournois.
 */
async function openGone(method: string, url: string, response: Response) {
  const id = url.match(/\/tournaments\/([^/?]+)/)?.[1]
  const body = (await response.json().catch(() => null)) as {
    code?: string
    message?: string
    details?: { canRestore?: boolean }
  } | null
  const deleted = body?.code === 'TOURNAMENT_DELETED'
  const missing =
    response.status === 404 && method === 'GET' && body?.message === 'Tournoi introuvable'
  if (!id || !(deleted || missing) || redirected === id) return
  redirected = id
  setTimeout(() => {
    redirected = ''
  }, 2000)
  if (missing) router.replace('/introuvable')
  else if (body?.details?.canRestore) router.replace({ pathname: '/corbeille', params: { id } })
  else router.replace({ pathname: '/supprime/[id]', params: { id } })
}
