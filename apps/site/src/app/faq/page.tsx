import type { Metadata } from 'next'
import Screen from '@/screens/faq'

export const metadata: Metadata = {
  title: 'Questions fréquentes',
  description:
    'MOJA, règles FFT, réseau au club, applications, paiements et données des joueurs : les réponses aux questions des JAP et des clubs.',
  alternates: { canonical: '/faq' },
}

export default function Page() {
  return <Screen />
}
