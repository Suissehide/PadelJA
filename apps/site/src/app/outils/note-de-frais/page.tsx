import type { Metadata } from 'next'
import Screen from '@/screens/outils/note-de-frais'

export const metadata: Metadata = {
  title: 'Note de frais de juge-arbitre padel',
  description:
    'Note de frais du juge-arbitre en PDF, sans compte : indemnités, kilomètres, repas. Les données restent dans votre navigateur.',
  alternates: { canonical: '/outils/note-de-frais' },
}

export default function Page() {
  return <Screen />
}
