import type { Metadata } from 'next'
import Screen from '@/screens/jap'

export const metadata: Metadata = {
  title: 'Pour les juges-arbitres de padel',
  description:
    "De l'import MOJA à l'export du classement : formule conseillée, planning des pistes, convocations, scores hors ligne, rapport du JA. Gratuit pour le JAP.",
  alternates: { canonical: '/jap' },
}

export default function Page() {
  return <Screen />
}
