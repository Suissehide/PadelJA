import type { Metadata } from 'next'
import Screen from '@/screens/outils/americano'

export const metadata: Metadata = {
  title: 'Générateur americano et mexicano de padel',
  description:
    "Générateur gratuit d'americano, mexicano et montante-descendante de padel : rotations, scores et classement, sans compte.",
  alternates: { canonical: '/outils/americano' },
}

export default function Page() {
  return <Screen />
}
