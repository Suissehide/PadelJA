import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/tableau'

export const generateMetadata = pageMetadata(
  '/outils/tableau',
  'Calculateur de tableau de padel',
  "Outil gratuit : indique le nombre de paires, de pistes et tes horaires, il propose le format FFT (tableau, poules, TMC) qui tient dans la journée avec l'heure de fin estimée.",
)

export default function Page() {
  return <Screen />
}
