import { ACADEMY_THEMES, type AcademyTheme } from '@padelja/fft-rules'
import type { Metadata } from 'next'
import { alternates, serverT } from '@/i18n/metadata'
import Screen from '@/screens/academie/[theme]'

type Props = { params: Promise<{ locale: string; theme: string }> }

export const dynamicParams = false
export const generateStaticParams = () => Object.keys(ACADEMY_THEMES).map((theme) => ({ theme }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, theme } = await params
  const t = serverT(locale)
  const label = t(ACADEMY_THEMES[theme as AcademyTheme])
  return {
    title: t('{label} : QCM juge-arbitre padel', { label }),
    description: t(
      "QCM « {label} » pour préparer l'examen de juge-arbitre de padel, d'après le guide de la compétition FFT de la saison.",
      { label },
    ),
    alternates: alternates(locale, `/academie/${theme}`),
  }
}

export default function Page() {
  return <Screen />
}
