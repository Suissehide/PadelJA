import type { Metadata } from 'next'
import Screen from '@/screens/circuit/[code]'

export const metadata: Metadata = {
  title: 'Circuit de padel',
  description: 'Calendrier des étapes et classement général du circuit de padel.',
}

export default function Page() {
  return <Screen />
}
