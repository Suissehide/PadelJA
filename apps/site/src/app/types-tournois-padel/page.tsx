import type { Metadata } from 'next'
import Screen from '@/screens/types-tournois-padel'

export const metadata: Metadata = {
  title: 'Les types de tournois de padel',
  description:
    "Catégories FFT de P25 à P2000 et formats de jeu (poules, élimination directe, consolante, americano, mexicano) en un coup d'œil.",
  alternates: { canonical: '/types-tournois-padel' },
}

export default function Page() {
  return <Screen />
}
