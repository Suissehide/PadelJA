import type { Metadata } from 'next'
import Screen from '@/screens/mentions-legales'

export const metadata: Metadata = {
  title: 'Mentions légales',
  description: 'Éditeur, directeur de la publication et hébergeur de Padel JA.',
  alternates: { canonical: '/mentions-legales' },
}

export default function Page() {
  return <Screen />
}
