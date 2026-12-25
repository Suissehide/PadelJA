import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/cgu'

export const generateMetadata = pageMetadata(
  '/cgu',
  "Conditions d'utilisation",
  "Règles d'utilisation de Padel JA pour les juges-arbitres, les clubs et les joueurs : compte, tarifs, paiements en ligne, contenus et responsabilités.",
)

export default function Page() {
  return <Screen />
}
