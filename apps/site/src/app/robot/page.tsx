import type { Metadata } from 'next'
import Screen from '@/screens/robot'

export const metadata: Metadata = {
  title: 'PadelJA-Bot',
  description:
    "Ce que lit le robot de Padel JA sur Ten'Up, à quelle fréquence, et comment demander son arrêt.",
  alternates: { canonical: '/robot' },
}

export default function Page() {
  return <Screen />
}
