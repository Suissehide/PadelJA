import { ACADEMY_THEMES, type AcademyTheme } from '@padelja/fft-rules'
import type { Metadata } from 'next'
import Screen from '@/screens/academie/[theme]'

type Props = { params: Promise<{ theme: string }> }

export const dynamicParams = false
export const generateStaticParams = () => Object.keys(ACADEMY_THEMES).map((theme) => ({ theme }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { theme } = await params
  const label = ACADEMY_THEMES[theme as AcademyTheme]
  return {
    title: `${label} : QCM juge-arbitre padel`,
    description: `QCM « ${label} » pour préparer l'examen de juge-arbitre de padel, d'après le guide de la compétition FFT de la saison.`,
    alternates: { canonical: `/academie/${theme}` },
  }
}

export default function Page() {
  return <Screen />
}
