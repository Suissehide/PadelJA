import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/types-tournois-padel'

export const generateMetadata = pageMetadata(
  '/types-tournois-padel',
  'Les types de tournois de padel',
  "Catégories FFT de P25 à P2000 et formats de jeu (poules, élimination directe, consolante, americano, mexicano) en un coup d'œil.",
)

export default function Page() {
  return <Screen />
}
