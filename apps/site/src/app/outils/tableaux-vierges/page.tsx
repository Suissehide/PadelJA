import type { Metadata } from 'next'
import Screen from '@/screens/outils/tableaux-vierges'

export const metadata: Metadata = {
  title: 'Tableaux vierges de padel à imprimer',
  description:
    'Tableaux vierges FFT à imprimer en PDF A4 : TDL, TMC (avec matchs de classement), de 4 à 48 paires.',
  alternates: { canonical: '/outils/tableaux-vierges' },
}

export default function Page() {
  return <Screen />
}
