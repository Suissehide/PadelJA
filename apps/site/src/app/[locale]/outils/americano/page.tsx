import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/americano'

export const generateMetadata = pageMetadata(
  '/outils/americano',
  'Générateur americano et mexicano de padel',
  "Générateur gratuit d'americano, mexicano et montante-descendante de padel : rotations, scores et classement, sans compte.",
)

export default function Page() {
  return <Screen />
}
