import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/jap'

export const generateMetadata = pageMetadata(
  '/jap',
  'Pour les juges-arbitres de padel',
  "De l'import MOJA à l'export du classement : formule conseillée, planning des pistes, convocations, scores hors ligne, rapport du JA. Gratuit pour le JAP.",
)

export default function Page() {
  return <Screen />
}
