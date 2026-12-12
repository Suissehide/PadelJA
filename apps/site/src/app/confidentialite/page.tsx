import type { Metadata } from 'next'
import Screen from '@/screens/confidentialite'

export const metadata: Metadata = {
  title: 'Politique de confidentialité',
  description:
    'Données collectées par Padel JA, pour quoi, combien de temps, chez quels prestataires, et comment exercer tes droits.',
  alternates: { canonical: '/confidentialite' },
}

export default function Page() {
  return <Screen />
}
