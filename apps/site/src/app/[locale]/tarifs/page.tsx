import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/tarifs'

export const generateMetadata = pageMetadata(
  '/tarifs',
  'Tarifs',
  "Le jour J est gratuit. Padel JA se rémunère uniquement sur les inscriptions payées en ligne, et l'abonnement Club Pro est facultatif.",
)

export default function Page() {
  return <Screen />
}
