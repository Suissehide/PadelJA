import type { Metadata } from 'next'
import Screen from '@/screens/outils/score'

export const metadata: Metadata = {
  title: 'Compteur de score de padel',
  description:
    'Compteur de score de padel en ligne, sur téléphone : formats FFT, point décisif, jeu décisif et super jeu décisif.',
  alternates: { canonical: '/outils/score' },
}

export default function Page() {
  return <Screen />
}
