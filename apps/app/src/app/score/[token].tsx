import {
  Button,
  Choices,
  colors,
  ErrorText,
  fonts,
  Meta,
  rules,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import { isMatchFormat, validateScore } from '@padelja/fft-rules'
import type { MatchScore, playerScoreViewSchema } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { z } from 'zod'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'

type View_ = z.infer<typeof playerScoreViewSchema>
const show = (s: MatchScore | null) => (s ?? []).map((x) => `${x.a}-${x.b}`).join(' ')

/**
 * Saisie du score par les joueurs (PJA-62), page ouverte en scannant le QR du match.
 * Une paire saisit, l'autre confirme le même score ; en cas de désaccord, le JAP tranche.
 */
export default function PlayerScorePage() {
  const t = useT()
  const { token } = useLocalSearchParams<{ token: string }>()
  const [m, setM] = useState<View_ | null>(null)
  const [side, setSide] = useState<'A' | 'B' | null>(null)
  const [sets, setSets] = useState([{ a: '', b: '' }])
  const [, setError] = useToastError()
  const [, setInfo] = useToastSuccess()

  const load = useCallback(async () => {
    const res = await api.GET('/public/scores/{token}', { params: { path: { token } } })
    if (res.data) setM(res.data)
    else setError(errorMessage(res.error))
  }, [token])
  useEffect(() => {
    load()
  }, [load])

  const score: MatchScore = sets
    .filter((s) => s.a !== '' || s.b !== '')
    .map((s) => ({ a: Number(s.a) || 0, b: Number(s.b) || 0 }))
  const check = m && isMatchFormat(m.format) && score.length ? validateScore(m.format, score) : null

  async function send(value: MatchScore) {
    if (!side) return
    const res = await api.POST('/public/scores/{token}', {
      params: { path: { token } },
      body: { side, score: value },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setInfo(
      res.data.status === 'VALIDATED'
        ? t('score.validated')
        : res.data.status === 'DISPUTED'
          ? t('score.disputed')
          : t('score.sent'),
    )
    load()
  }

  const finished = m && !['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'].includes(m.status)
  const toConfirm = m?.proposedScore && side && m.proposedBy !== side ? m.proposedScore : null

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {m ? (
          <>
            <Text style={styles.kicker}>
              {m.tournament.toUpperCase()} · {t.label(m.eventLabel)} · {t.label(m.label)}
            </Text>
            <Title>{t('score.title')}</Title>
            <Text style={styles.big}>A · {m.teamA}</Text>
            <Text style={styles.big}>B · {m.teamB}</Text>
            {finished ? (
              <Text style={styles.big}>{t('score.finished', { score: show(m.score) })}</Text>
            ) : (
              <>
                <Meta>{t('score.yourPair')}</Meta>
                <Choices<'A' | 'B' | ''>
                  options={[
                    { value: 'A', label: t('score.pair', { side: 'A' }) },
                    { value: 'B', label: t('score.pair', { side: 'B' }) },
                  ]}
                  value={side ?? ''}
                  onChange={(v) => setSide(v || null)}
                />
                {m.proposedScore ? (
                  <Text style={m.dispute ? styles.error : styles.meta}>
                    {m.dispute ? `${t('score.dispute')} · ` : ''}
                    {t('score.enteredBy', {
                      side: m.proposedBy ?? '',
                      score: show(m.proposedScore),
                    })}
                  </Text>
                ) : null}
                {toConfirm ? (
                  <Button
                    label={t('score.confirm', { score: show(toConfirm) })}
                    onPress={() => send(toConfirm)}
                  />
                ) : null}
                {side ? (
                  <>
                    <Meta>{t(toConfirm ? 'score.orReal' : 'score.perSet')}</Meta>
                    {(['a', 'b'] as const).map((k) => (
                      <View key={k} style={styles.teamBlock}>
                        <Text style={styles.teamName}>{k === 'a' ? m.teamA : m.teamB}</Text>
                        <View style={styles.steppers}>
                          {sets.map((x, i) => {
                            const v = Number(x[k] || 0)
                            const set = (n: number) =>
                              setSets(
                                sets.map((y, j) =>
                                  j === i ? { ...y, [k]: String(Math.max(0, Math.min(99, n))) } : y,
                                ),
                              )
                            return (
                              // biome-ignore lint/suspicious/noArrayIndexKey: sets dans l'ordre
                              <View key={i} style={styles.stepper}>
                                <Pressable
                                  accessibilityLabel={t('score.minus', { n: i + 1 })}
                                  onPress={() => set(v - 1)}
                                  style={styles.stepBtn}
                                >
                                  <Text style={styles.stepSign}>−</Text>
                                </Pressable>
                                <Text style={styles.stepValue}>{x[k] === '' ? '·' : v}</Text>
                                <Pressable
                                  accessibilityLabel={t('score.plus', { n: i + 1 })}
                                  onPress={() => set(v + 1)}
                                  style={styles.stepBtn}
                                >
                                  <Text style={styles.stepSign}>+</Text>
                                </Pressable>
                              </View>
                            )
                          })}
                        </View>
                      </View>
                    ))}
                    {sets.length < 3 ? (
                      <Button
                        label={t('score.addSet')}
                        variant="discret"
                        onPress={() => setSets([...sets, { a: '', b: '' }])}
                      />
                    ) : null}
                    {check && !check.ok ? (
                      // Le détail de la règle n'existe qu'en français
                      <ErrorText>{t.locale === 'fr' ? check.error : t('score.invalid')}</ErrorText>
                    ) : null}
                    <Button
                      label={t('score.send')}
                      onPress={() => send(score)}
                      disabled={!check?.ok}
                    />
                  </>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  teamBlock: { gap: 8, borderTopWidth: 1.5, borderColor: colors.encre, paddingTop: 12 },
  teamName: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  steppers: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  stepBtn: { width: 40, height: 52, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontFamily: fonts.monoBold, fontSize: 22, color: colors.encre },
  stepValue: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.encre,
    minWidth: 36,
    textAlign: 'center',
  },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  grow: { flex: 1 },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
