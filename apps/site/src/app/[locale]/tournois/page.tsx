import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/tournois'

export const generateMetadata = pageMetadata(
  '/tournois',
  'Trouver un tournoi de padel près de chez vous',
  'Tournois de padel FFT à venir : filtrez par ville, catégorie (P25 à P2000) et genre, voyez les places restantes et inscrivez-vous en ligne.',
)

export default function Page() {
  return <Screen />
}
