import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/tournoi-padel-entreprise'

export const generateMetadata = pageMetadata(
  '/tournoi-padel-entreprise',
  'Tournoi de padel entreprise et CSE',
  'Un tournoi de padel clé en main pour vos équipes : inscriptions des salariés en ligne, formats amicaux, classement et podium en direct.',
)

export default function Page() {
  return <Screen />
}
