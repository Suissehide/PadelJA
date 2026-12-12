import type { Metadata } from 'next'
import Screen from '@/screens/not-found'

export const metadata: Metadata = {
  title: 'Page introuvable',
  robots: { index: false },
}

export default function NotFound() {
  return <Screen />
}
