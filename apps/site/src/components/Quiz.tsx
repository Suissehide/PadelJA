'use client'

import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { AcademyQuestion } from '@padelja/fft-rules'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { RawText, Text, useT } from '@/i18n'
import { useAcademy } from '@/i18n/label'
import { track } from '@/lib/analytics'
import { ExamText } from './ExamText'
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
  const t = useT()
  const translated = useAcademy()
  const exam = seconds !== undefined
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [left, setLeft] = useState(seconds ?? 0)
  const done = i >= questions.length || (exam && left <= 0)
  const q = questions[i]
  const picked = picks[i]

  useEffect(() => {
    if (!exam || done) return
    const timer = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(timer)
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
          {t('{score} / {n} bonnes réponses', { score, n: questions.length })}
        </Text>
        {exam && left <= 0 ? <Text style={site.p}>Temps écoulé.</Text> : null}
        {wrong.map((x) => (
          <View key={x.id} style={styles.card}>
            <ExamText style={styles.q} text={x.question} />
            <RawText style={styles.ok}>
              {t('Réponse : {answer}', { answer: translated(x.choices[x.answer] ?? '') })}
            </RawText>
            <ExamText style={styles.meta} text={x.explanation} />
            <RawText style={styles.meta}>{t('Source : {source}.', { source: x.source })}</RawText>
          </View>
        ))}
        <Text style={site.p}>
          Le jour du tournoi, Padel JA applique ces règles pour vous : formats, repos, barèmes.
        </Text>
        <View style={site.actions}>
          <Button
            label={t('Essayer Padel JA')}
            onPress={() => cta(`academie-${name}`, '/connexion')}
          />
        </View>
      </View>
    )
  }
  if (!q) return null
  return (
    <View style={styles.wrap}>
      {t.locale === 'fr' ? null : (
        <Text style={styles.meta}>
          L'examen se passe en français : le texte d'origine reste sous chaque traduction.
        </Text>
      )}
      <Text style={styles.meta}>
        {t('Question {i} / {n}', { i: i + 1, n: questions.length })}
        {exam ? ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}
      </Text>
      <ExamText style={styles.q} text={q.question} />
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
            <ExamText style={styles.choiceText} text={c} />
          </Pressable>
        )
      })}
      {!exam && picked !== undefined ? (
        <>
          <Text style={picked === q.answer ? styles.ok : styles.ko}>
            {picked === q.answer
              ? 'Bonne réponse.'
              : t('Non : {answer}.', { answer: translated(q.choices[q.answer] ?? '') })}
          </Text>
          <ExamText style={styles.meta} text={q.explanation} />
          <RawText style={styles.meta}>{t('Source : {source}.', { source: q.source })}</RawText>
          <Button label={t('Question suivante')} onPress={() => setI(i + 1)} />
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
