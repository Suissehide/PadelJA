import type { Metadata } from 'next'
import Screen from '@/screens/academie/examen'

export const metadata: Metadata = {
  title: 'Examen blanc de juge-arbitre padel',
  description:
    "Examen blanc de 20 questions chronométré pour s'entraîner à l'examen de juge-arbitre de padel FFT.",
  alternates: { canonical: '/academie/examen' },
}

export default function Page() {
  return <Screen />
}
