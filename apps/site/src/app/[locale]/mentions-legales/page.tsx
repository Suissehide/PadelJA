import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/mentions-legales'

export const generateMetadata = pageMetadata(
  '/mentions-legales',
  'Mentions légales',
  'Éditeur, directeur de la publication et hébergeur de Padel JA.',
)

export default function Page() {
  return <Screen />
}
