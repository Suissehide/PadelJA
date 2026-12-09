import {
  ACADEMY_THEMES,
  type AcademyTheme,
  academyQuestions,
  rng,
  shuffle,
} from '@padelja/fft-rules'
import { Link, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { Text } from 'react-native'
import { Quiz } from '@/components/Quiz'
import { SitePage, site } from '@/components/Site'

/** Entraînement par thème (PJA-94) : une page par thème pour le référencement. */
export default function AcademyThemePage() {
  const { theme } = useLocalSearchParams<{ theme: AcademyTheme }>()
  const label = ACADEMY_THEMES[theme] ?? 'Thème inconnu'
  const questions = useMemo(
    () =>
      shuffle(
        academyQuestions().filter((q) => q.theme === theme),
        rng(String(Date.now())),
      ).slice(0, 20),
    [theme],
  )
  return (
    <SitePage
      page={`academie-${theme}`}
      title={`${label} : QCM juge-arbitre padel`}
      description={`QCM « ${label} » pour préparer l'examen de juge-arbitre de padel, d'après le guide de la compétition FFT de la saison.`}
    >
      <Text style={site.kicker}>ACADÉMIE JA · ENTRAÎNEMENT</Text>
      <Text style={site.h1}>{label}</Text>
      <Quiz questions={questions} name={theme} />
      <Link href="/academie" style={site.p}>
        ← Tous les thèmes
      </Link>
    </SitePage>
  )
}
