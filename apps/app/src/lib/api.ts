import { createApiClient } from '@padelja/api-client'
import { translatePhrase } from '@padelja/shared'
import { router } from 'expo-router'
import { eventFor, track } from './analytics'
import { API_URL, authHeaders } from './auth'
import { devUserId } from './devUser'
import { errorText, getLocale, tr } from './i18n'
import { impersonation } from './impersonation'
import { requireLogin } from './loginRedirect'
import { offlineMiddleware } from './offline'

export const api = createApiClient(API_URL)

api.use({
  async onRequest({ request }) {
    for (const [name, value] of Object.entries(await authHeaders()))
      request.headers.set(name, value)
    // Langue de l'interface : l'API la retient à l'inscription et l'utilise pour les e-mails (PJA-101)
    request.headers.set('accept-language', getLocale())
    const devUser = await devUserId()
    if (devUser) request.headers.set('x-dev-user-id', devUser)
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
    if (response.status === 401) {
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as { code?: string } | null
      if (body?.code === 'AUTH_REQUIRED') await requireLogin()
    }
  },
})
api.use(
  offlineMiddleware(async () => ({
    ...(await authHeaders()),
    ...(await devUserId().then((id) => id && { 'x-dev-user-id': id })),
    ...(await impersonation().then((i) => i && { 'x-impersonate': i.userId })),
  })),
)

/**
 * Message d'erreur de l'API (`{ code, message }`) ou repli lisible. « Connexion requise » donne une
 * chaîne vide (jamais de toast) : la page réservée ouvre déjà /connexion (requireLogin), et ce toast
 * y restait affiché après une déconnexion.
 */
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'AUTH_REQUIRED')
    return ''
  if (error && typeof error === 'object' && 'message' in error)
    return (
      translatePhrase(getLocale(), String(error.message)) ??
      ('code' in error ? errorText(error.code) : null) ??
      String(error.message)
    )
  return tr('error.offline')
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
  else if (body?.details?.canRestore)
    router.replace({ pathname: '/tournois', params: { vue: 'corbeille', id } })
  else router.replace({ pathname: '/supprime/[id]', params: { id } })
}
