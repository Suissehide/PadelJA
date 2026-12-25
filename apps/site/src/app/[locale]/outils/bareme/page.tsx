import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/bareme'

export const generateMetadata = pageMetadata(
  '/outils/bareme',
  'Barème de points FFT padel',
  'Barème officiel des points FFT padel de la saison : points de chaque place selon la catégorie (P25 à P2000) et le nombre de paires.',
)

export default function Page() {
  return <Screen />
}
