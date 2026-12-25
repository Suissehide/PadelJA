import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/academie/index'

export const generateMetadata = pageMetadata(
  '/academie',
  'Académie JA : QCM et examen blanc de juge-arbitre padel',
  "Préparez l'examen de juge-arbitre de padel : QCM par thème, examen blanc de 20 questions chronométré et exercices de calcul de points, d'après le guide de la compétition FFT.",
)

export default function Page() {
  return <Screen />
}
