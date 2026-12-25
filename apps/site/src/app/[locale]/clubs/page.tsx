import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/clubs'

export const generateMetadata = pageMetadata(
  '/clubs',
  'Pour les clubs de padel',
  'Inscriptions et paiements en ligne, écran TV à tes couleurs et page publique pour les tournois de padel de ton club. Zéro commission pour le club.',
)

export default function Page() {
  return <Screen />
}
