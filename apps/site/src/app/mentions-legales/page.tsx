import type { Metadata } from 'next'
import Screen from '@/screens/mentions-legales'

export const metadata: Metadata = {
  title: 'Mentions légales et confidentialité',
  description: 'Éditeur, hébergement et traitement des données personnelles de Padel JA.',
  alternates: { canonical: '/mentions-legales' },
}

export default function Page() {
  return <Screen />
}
