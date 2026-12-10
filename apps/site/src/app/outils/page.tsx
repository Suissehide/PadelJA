import type { Metadata } from 'next'
import Screen from '@/screens/outils/index'

export const metadata: Metadata = {
  title: 'Outils gratuits pour le padel FFT',
  description:
    'Calculateur de tableau, barème de points, tableaux vierges, note de frais, compteur de score et générateur americano, gratuits et sans compte.',
  alternates: { canonical: '/outils' },
}

export default function Page() {
  return <Screen />
}
