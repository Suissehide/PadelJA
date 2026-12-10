import type { Metadata } from 'next'
import Screen from '@/screens/guide-organiser-tournoi-padel'

export const metadata: Metadata = {
  title: 'Organiser un tournoi de padel, étape par étape',
  description:
    'Date et catégorie, homologation FFT, inscriptions, format, planning, jour J et après : le guide pour organiser un tournoi de padel.',
  alternates: { canonical: '/guide-organiser-tournoi-padel' },
}

export default function Page() {
  return <Screen />
}
