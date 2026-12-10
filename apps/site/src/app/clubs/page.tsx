import type { Metadata } from 'next'
import Screen from '@/screens/clubs'

export const metadata: Metadata = {
  title: 'Pour les clubs de padel',
  description:
    'Inscriptions et paiements en ligne, écran TV à tes couleurs et page publique pour les tournois de padel de ton club. Zéro commission pour le club.',
  alternates: { canonical: '/clubs' },
}

export default function Page() {
  return <Screen />
}
