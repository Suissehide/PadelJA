import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/fonctionnalites'

export const generateMetadata = pageMetadata(
  '/fonctionnalites',
  'Fonctionnalités',
  'Inscriptions en ligne, MOJA, tirage, planning des pistes, scores, TV, convocations, hors ligne, page club, marque blanche, sponsors et rapport du JA.',
)

export default function Page() {
  return <Screen />
}
