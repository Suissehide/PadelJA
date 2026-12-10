import type { Metadata } from 'next'
import Screen from '@/screens/outils/tableau'

export const metadata: Metadata = {
  title: 'Calculateur de tableau de padel',
  description:
    "Outil gratuit : indique le nombre de paires, de pistes et tes horaires, il propose le format FFT (tableau, poules, TMC) qui tient dans la journée avec l'heure de fin estimée.",
  alternates: { canonical: '/outils/tableau' },
}

export default function Page() {
  return <Screen />
}
