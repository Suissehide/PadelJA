import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/tableaux-vierges'

export const generateMetadata = pageMetadata(
  '/outils/tableaux-vierges',
  'Tableaux vierges de padel à imprimer',
  'Tableaux vierges FFT à imprimer en PDF A4 : TDL, TMC (avec matchs de classement), de 4 à 48 paires.',
)

export default function Page() {
  return <Screen />
}
