import type { Metadata } from 'next'
import Screen from '@/screens/tarifs'

export const metadata: Metadata = {
  title: 'Tarifs',
  description:
    "Le jour J est gratuit. Padel JA se rémunère uniquement sur les inscriptions payées en ligne, et l'abonnement Club Pro est facultatif.",
  alternates: { canonical: '/tarifs' },
}

export default function Page() {
  return <Screen />
}
