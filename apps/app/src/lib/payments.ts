import { Linking, Platform } from 'react-native'
import { api, errorMessage } from '@/lib/api'

/**
 * Page Stripe (Checkout, onboarding Connect, portail) : même onglet sur le web, navigateur sur
 * mobile. Sur le web, un nouvel onglet ouvert après l'appel à l'API serait bloqué par le
 * navigateur (plus dans le geste de l'utilisateur).
 */
export function openStripe(url: string) {
  if (Platform.OS === 'web') window.location.assign(url)
  else Linking.openURL(url)
}

/** Ouvre Stripe Checkout pour payer la place tenue (PJA-56). */
export async function payOnline(token: string, onError: (message: string) => void) {
  const res = await api.POST('/public/registrations/{token}/checkout', {
    params: { path: { token } },
  })
  if (res.data) openStripe(res.data.url)
  else onError(errorMessage(res.error))
}

/** Paiement par joueur : la part du lien reçu, ou les deux parts de la paire. */
export async function payShare(
  payToken: string,
  both: boolean,
  onError: (message: string) => void,
) {
  const res = await api.POST('/public/shares/{payToken}/checkout', {
    params: { path: { payToken } },
    body: { both },
  })
  if (res.data) openStripe(res.data.url)
  else onError(errorMessage(res.error))
}

/** Retour de Stripe : fait valider le paiement avant de relire la page. Le webhook rattrape un échec. */
export async function confirmPayment(token: string, session?: string) {
  if (!session) return
  await api
    .POST('/public/checkout/confirm', { body: { token, sessionId: session } })
    .catch(() => undefined)
}
