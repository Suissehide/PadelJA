import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/robot'

export const generateMetadata = pageMetadata(
  '/robot',
  'PadelJA-Bot',
  "Ce que lit le robot de Padel JA sur Ten'Up, à quelle fréquence, et comment demander son arrêt.",
)

export default function Page() {
  return <Screen />
}
