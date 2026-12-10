import type { Metadata } from 'next'
import Screen from '@/screens/academie/index'

export const metadata: Metadata = {
  title: 'Académie JA : QCM et examen blanc de juge-arbitre padel',
  description:
    "Préparez l'examen de juge-arbitre de padel : QCM par thème, examen blanc de 20 questions chronométré et exercices de calcul de points, d'après le guide de la compétition FFT.",
  alternates: { canonical: '/academie' },
}

export default function Page() {
  return <Screen />
}
