import type { Metadata } from 'next'
import Screen from '@/screens/outils/bareme'

export const metadata: Metadata = {
  title: 'Barème de points FFT padel',
  description:
    'Barème officiel des points FFT padel de la saison : points de chaque place selon la catégorie (P25 à P2000) et le nombre de paires.',
  alternates: { canonical: '/outils/bareme' },
}

export default function Page() {
  return <Screen />
}
