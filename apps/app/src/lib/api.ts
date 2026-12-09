import { createApiClient } from '@padelja/api-client'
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
  onResponse({ request, response }) {
    const name = response.ok && eventFor(request.method, request.url)
    if (name) track(name)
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
