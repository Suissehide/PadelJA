import type { Metadata } from 'next'
import Screen from '@/screens/tournois'

export const metadata: Metadata = {
  title: 'Trouver un tournoi de padel près de chez vous',
  description:
    'Tournois de padel FFT à venir : filtrez par ville, catégorie (P25 à P2000) et genre, voyez les places restantes et inscrivez-vous en ligne.',
  alternates: { canonical: '/tournois' },
}

export default function Page() {
  return <Screen />
}
