import type { Metadata } from 'next'
import Screen from '@/screens/cgu'

export const metadata: Metadata = {
  title: "Conditions d'utilisation",
  description:
    "Règles d'utilisation de Padel JA pour les juges-arbitres, les clubs et les joueurs : compte, tarifs, paiements en ligne, contenus et responsabilités.",
  alternates: { canonical: '/cgu' },
}

export default function Page() {
  return <Screen />
}
