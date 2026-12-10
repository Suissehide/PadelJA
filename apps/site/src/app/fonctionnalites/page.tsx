import type { Metadata } from 'next'
import Screen from '@/screens/fonctionnalites'

export const metadata: Metadata = {
  title: 'Fonctionnalités',
  description:
    'Inscriptions en ligne, MOJA, tirage, planning des pistes, scores, TV, convocations, hors ligne, page club, marque blanche, sponsors et rapport du JA.',
  alternates: { canonical: '/fonctionnalites' },
}

export default function Page() {
  return <Screen />
}
