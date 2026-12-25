import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/confidentialite'

export const generateMetadata = pageMetadata(
  '/confidentialite',
  'Politique de confidentialité',
  'Données collectées par Padel JA, pour quoi, combien de temps, chez quels prestataires, et comment exercer tes droits.',
)

export default function Page() {
  return <Screen />
}
