import { Linking } from 'react-native'
import { api, errorMessage } from '@/lib/api'

/** Ouvre Stripe Checkout pour payer la place tenue (PJA-56). */
export async function payOnline(token: string, onError: (message: string) => void) {
  const res = await api.POST('/public/registrations/{token}/checkout', {
    params: { path: { token } },
  })
  if (res.data) Linking.openURL(res.data.url)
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
  if (res.data) Linking.openURL(res.data.url)
  else onError(errorMessage(res.error))
}
