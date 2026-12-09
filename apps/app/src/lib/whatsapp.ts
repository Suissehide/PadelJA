import { Linking } from 'react-native'

/** Lien WhatsApp pré-rempli ; numéro français 06… converti en 336…, sinon le JAP choisit le contact. */
export function openWhatsApp(phone: string | null, text: string) {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0(?=\d{9}$)/, '33')
  return Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`)
}
