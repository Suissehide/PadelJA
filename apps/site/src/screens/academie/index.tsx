'use client'

import { Button, Field } from '@padelja/design-system'
import { ACADEMY_THEMES, academyQuestions, calcExercise } from '@padelja/fft-rules'
import { Link } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { ExamText } from '@/components/ExamText'
import { SitePage, site } from '@/components/Site'
import { RawText, Text, useT } from '@/i18n'

/** Académie JA (PJA-94) : entraînement par thème, examen blanc, exercices de calcul. Sans compte. */
export default function AcademyPage() {
  const t = useT()
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const q of academyQuestions()) c[q.theme] = (c[q.theme] ?? 0) + 1
    return c
  }, [])
  const [seed, setSeed] = useState('padelja')
  useEffect(() => setSeed(String(Date.now())), [])
  const ex = useMemo(() => calcExercise(seed), [seed])
  const [answer, setAnswer] = useState('')
  const [shown, setShown] = useState(false)

  return (
    <SitePage
      page="academie"
      title="Académie JA : QCM et examen blanc de juge-arbitre padel"
      description="Préparez l'examen de juge-arbitre de padel : QCM par thème, examen blanc de 20 questions chronométré et exercices de calcul de points, d'après le guide de la compétition FFT."
    >
      <Text style={site.kicker}>ACADÉMIE JA · GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Académie JA</Text>
      <Text style={site.p}>
        Des questions tirées des règles FFT de la saison, chacune avec sa source dans le guide de la
        compétition.
      </Text>
      <View style={site.card}>
        <Link href="/academie/examen" style={site.h2}>
          Examen blanc →
        </Link>
        <Text style={site.p}>20 questions, 20 minutes, correction à la fin.</Text>
      </View>
      <Text style={site.h2}>S'entraîner par thème</Text>
      <View style={site.row}>
        {Object.entries(ACADEMY_THEMES).map(([theme, label]) => (
          <View key={theme} style={site.card}>
            <Link href={{ pathname: '/academie/[theme]', params: { theme } }} style={site.h2}>
              {t(label)} →
            </Link>
            <Text style={site.p}>
              {t('{n} questions, correction immédiate.', { n: counts[theme] ?? 0 })}
            </Text>
          </View>
        ))}
      </View>
      <Text style={site.h2}>Exercice de calcul</Text>
      <View style={site.card}>
        <ExamText style={site.p} text={ex.question} />
        <Field
          label={t('Votre réponse (points)')}
          value={answer}
          onChangeText={setAnswer}
          keyboardType="number-pad"
        />
        {shown ? (
          <>
            <RawText style={site.p}>
              {Number(answer) === ex.answer
                ? t('Juste.')
                : t('Réponse : {answer} points.', { answer: ex.answer })}
            </RawText>
            <ExamText style={site.p} text={ex.explanation} />
            <RawText style={site.p}>{t('Source : {source}.', { source: ex.source })}</RawText>
          </>
        ) : null}
        <View style={site.actions}>
          <Button label={t('Corriger')} onPress={() => setShown(true)} />
          <Button
            label={t('Autre exercice')}
            variant="discret"
            onPress={() => {
              setSeed(String(Date.now()))
              setAnswer('')
              setShown(false)
            }}
          />
        </View>
      </View>
    </SitePage>
  )
}
