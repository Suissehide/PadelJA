import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/score'

export const generateMetadata = pageMetadata(
  '/outils/score',
  'Compteur de score de padel',
  'Compteur de score de padel en ligne, sur téléphone : formats FFT, point décisif, jeu décisif et super jeu décisif.',
)

export default function Page() {
  return <Screen />
}
