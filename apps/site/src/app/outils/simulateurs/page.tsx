import type { Metadata } from 'next'
import Screen from '@/screens/outils/simulateurs'

export const metadata: Metadata = {
  title: 'Simulateurs de points FFT padel',
  description:
    'À quels tournois FFT padel pouvez-vous vous inscrire selon votre classement, et quel résultat vous faut-il pour gagner les points qui manquent.',
  alternates: { canonical: '/outils/simulateurs' },
}

export default function Page() {
  return <Screen />
}
