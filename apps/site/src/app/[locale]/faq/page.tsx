import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/faq'

export const generateMetadata = pageMetadata(
  '/faq',
  'Questions fréquentes',
  'MOJA, règles FFT, réseau au club, applications, paiements et données des joueurs : les réponses aux questions des JAP et des clubs.',
)

export default function Page() {
  return <Screen />
}
