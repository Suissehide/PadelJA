import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/outils/simulateurs'

export const generateMetadata = pageMetadata(
  '/outils/simulateurs',
  'Simulateurs de points FFT padel',
  'À quels tournois FFT padel pouvez-vous vous inscrire selon votre classement, et quel résultat vous faut-il pour gagner les points qui manquent.',
)

export default function Page() {
  return <Screen />
}
