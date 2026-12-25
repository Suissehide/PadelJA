import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/note-de-frais'

export const generateMetadata = pageMetadata(
  '/outils/note-de-frais',
  'Note de frais de juge-arbitre padel',
  'Note de frais du juge-arbitre en PDF, sans compte : indemnités, kilomètres, repas. Les données restent dans votre navigateur.',
)

export default function Page() {
  return <Screen />
}
