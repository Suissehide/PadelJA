'use client'

import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { AcademyQuestion } from '@padelja/fft-rules'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { track } from '@/lib/analytics'
import { cta, site } from './Site'

/**
 * Questionnaire de l'Académie JA (PJA-94). Entraînement : correction immédiate. Examen (`seconds`) :
 * chronométré, correction à la fin.
 */
export function Quiz({
  questions,
  seconds,
  name,
}: {
  questions: AcademyQuestion[]
  seconds?: number
  name: string
}) {
  const exam = seconds !== undefined
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [left, setLeft] = useState(seconds ?? 0)
  const done = i >= questions.length || (exam && left <= 0)
  const q = questions[i]
  const picked = picks[i]

  useEffect(() => {
    if (!exam || done) return
    const t = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(t)
  }, [exam, done])
  useEffect(() => {
    if (done) track(`academie-fin-${name}`)
  }, [done, name])

  function pick(k: number) {
    if (picked !== undefined) return
    const next = [...picks]
    next[i] = k
    setPicks(next)
    if (exam) setI(i + 1)
  }

  if (done) {
    const score = questions.filter((x, k) => picks[k] === x.answer).length
    const wrong = questions.filter((x, k) => picks[k] !== x.answer)
    return (
      <View style={styles.wrap}>
        <Text style={site.h2}>
          {score} / {questions.length} bonnes réponses
        </Text>
        {exam && left <= 0 ? <Text style={site.p}>Temps écoulé.</Text> : null}
        {wrong.map((x) => (
          <View key={x.id} style={styles.card}>
            <Text style={styles.q}>{x.question}</Text>
            <Text style={styles.ok}>Réponse : {x.choices[x.answer]}</Text>
            <Text style={styles.meta}>
              {x.explanation} Source : {x.source}.
            </Text>
          </View>
        ))}
        <Text style={site.p}>
          Le jour du tournoi, Padel JA applique ces règles pour vous : formats, repos, barèmes.
        </Text>
        <View style={site.actions}>
          <Button label="Essayer Padel JA" onPress={() => cta(`academie-${name}`, '/connexion')} />
        </View>
      </View>
    )
  }
  if (!q) return null
  return (
    <View style={styles.wrap}>
      <Text style={styles.meta}>
        Question {i + 1} / {questions.length}
        {exam ? ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}
      </Text>
      <Text style={styles.q}>{q.question}</Text>
      {q.choices.map((c, k) => {
        const state =
          exam || picked === undefined ? null : k === q.answer ? 'ok' : k === picked ? 'ko' : null
        return (
          <Pressable
            key={c}
            accessibilityRole="button"
            onPress={() => pick(k)}
            style={[
              styles.choice,
              state === 'ok' && styles.choiceOk,
              state === 'ko' && styles.choiceKo,
            ]}
          >
            <Text style={styles.choiceText}>{c}</Text>
          </Pressable>
        )
      })}
      {!exam && picked !== undefined ? (
        <>
          <Text style={picked === q.answer ? styles.ok : styles.ko}>
            {picked === q.answer ? 'Bonne réponse.' : `Non : ${q.choices[q.answer]}.`}
          </Text>
          <Text style={styles.meta}>
            {q.explanation} Source : {q.source}.
          </Text>
          <Button label="Question suivante" onPress={() => setI(i + 1)} />
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 10, maxWidth: 720 },
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 4 },
  q: { fontFamily: fonts.monoBold, fontSize: 17, lineHeight: 24, color: colors.encre },
  choice: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12 },
  choiceOk: { borderColor: colors.piste, borderWidth: 3 },
  choiceKo: { borderColor: colors.alerte, borderWidth: 3 },
  choiceText: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  ok: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.piste },
  ko: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.alerte },
  meta: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.grisTexte },
})
