import { pageMetadata } from '@/i18n/metadata'
import Screen from '@/screens/academie/examen'

export const generateMetadata = pageMetadata(
  '/academie/examen',
  'Examen blanc de juge-arbitre padel',
  "Examen blanc de 20 questions chronométré pour s'entraîner à l'examen de juge-arbitre de padel FFT.",
)

export default function Page() {
  return <Screen />
}
