import type { Metadata } from 'next'
import Screen from '@/screens/joueurs'

export const metadata: Metadata = {
  title: 'Pour les joueurs de padel',
  description:
    "Suis ton tournoi de padel en direct avec son code : ton heure, ta piste, ton adversaire, l'alerte quand ton match est appelé. Gratuit, sans compte.",
  alternates: { canonical: '/joueurs' },
}

export default function Page() {
  return <Screen />
}
