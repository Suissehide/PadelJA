import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/joueurs'

export const generateMetadata = pageMetadata(
  '/joueurs',
  'Pour les joueurs de padel',
  "Suis ton tournoi de padel en direct avec son code : ton heure, ta piste, ton adversaire, l'alerte quand ton match est appelé. Gratuit, sans compte.",
)

export default function Page() {
  return <Screen />
}
