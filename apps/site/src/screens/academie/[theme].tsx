'use client'

import {
  ACADEMY_THEMES,
  type AcademyTheme,
  academyQuestions,
  rng,
  shuffle,
} from '@padelja/fft-rules'
import { Link, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Quiz } from '@/components/Quiz'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'

/** Entraînement par thème (PJA-94) : une page par thème pour le référencement. */
export default function AcademyThemePage() {
  const { theme } = useLocalSearchParams<{ theme: AcademyTheme }>()
  const t = useT()
  const label = t(ACADEMY_THEMES[theme] ?? 'Thème inconnu')
  // Tirage fixe au rendu serveur, puis aléatoire dans le navigateur (pas d'écart à l'hydratation)
  const [seed, setSeed] = useState('padelja')
  useEffect(() => setSeed(String(Date.now())), [])
  const questions = useMemo(
    () =>
      shuffle(
        academyQuestions().filter((q) => q.theme === theme),
        rng(seed),
      ).slice(0, 20),
    [theme, seed],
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
