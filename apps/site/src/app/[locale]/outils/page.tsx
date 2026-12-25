import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/index'

export const generateMetadata = pageMetadata(
  '/outils',
  'Outils gratuits pour le padel FFT',
  'Calculateur de tableau, barème de points, tableaux vierges, note de frais, compteur de score et générateur americano, gratuits et sans compte.',
)

export default function Page() {
  return <Screen />
}
