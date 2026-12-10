import type { Metadata } from 'next'
import Screen from '@/screens/tournoi-padel-entreprise'

export const metadata: Metadata = {
  title: 'Tournoi de padel entreprise et CSE',
  description:
    'Un tournoi de padel clé en main pour vos équipes : inscriptions des salariés en ligne, formats amicaux, classement et podium en direct.',
  alternates: { canonical: '/tournoi-padel-entreprise' },
}

export default function Page() {
  return <Screen />
}
