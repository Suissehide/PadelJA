import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { isMatchFormat, validateScore } from '@padelja/fft-rules'
import type { MatchScore, playerScoreViewSchema } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { z } from 'zod'
import { api, errorMessage } from '@/lib/api'

type View_ = z.infer<typeof playerScoreViewSchema>
const show = (s: MatchScore | null) => (s ?? []).map((x) => `${x.a}-${x.b}`).join(' ')

/**
 * Saisie du score par les joueurs (PJA-62), page ouverte en scannant le QR du match.
 * Une paire saisit, l'autre confirme le même score ; en cas de désaccord, le JAP tranche.
 */
export default function PlayerScorePage() {
  const { token } = useLocalSearchParams<{ token: string }>()
  const [m, setM] = useState<View_ | null>(null)
  const [side, setSide] = useState<'A' | 'B' | null>(null)
  const [sets, setSets] = useState([{ a: '', b: '' }])
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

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
        ? 'Score validé, merci ! Le tableau est à jour.'
        : res.data.status === 'DISPUTED'
          ? 'Le score ne correspond pas à celui de vos adversaires : le juge-arbitre va trancher.'
          : 'Score envoyé : vos adversaires (ou le juge-arbitre) doivent le confirmer.',
    )
    load()
  }

  const finished = m && !['PENDING', 'READY', 'CALLED', 'IN_PROGRESS'].includes(m.status)
  const toConfirm = m?.proposedScore && side && m.proposedBy !== side ? m.proposedScore : null

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {m ? (
          <>
            <Text style={styles.kicker}>
              {m.tournament.toUpperCase()} · {m.eventLabel} · {m.label}
            </Text>
            <Text style={styles.title}>Score</Text>
            <Text style={styles.big}>A · {m.teamA}</Text>
            <Text style={styles.big}>B · {m.teamB}</Text>
            {finished ? (
              <Text style={styles.big}>Match terminé : {show(m.score)}</Text>
            ) : (
              <>
                <Text style={styles.meta}>Votre paire :</Text>
                <Choices<'A' | 'B' | ''>
                  options={[
                    { value: 'A', label: 'Paire A' },
                    { value: 'B', label: 'Paire B' },
                  ]}
                  value={side ?? ''}
                  onChange={(v) => setSide(v || null)}
                />
                {m.proposedScore ? (
                  <Text style={m.dispute ? styles.error : styles.meta}>
                    {m.dispute ? 'Désaccord signalé au JAP · ' : ''}Saisi par la paire{' '}
                    {m.proposedBy} : {show(m.proposedScore)} (jeux de la paire A en premier)
                  </Text>
                ) : null}
                {toConfirm ? (
                  <Button label={`Confirmer ${show(toConfirm)}`} onPress={() => send(toConfirm)} />
                ) : null}
                {side ? (
                  <>
                    <Text style={styles.meta}>
                      {toConfirm ? 'Ou saisissez le vrai score :' : 'Jeux par set :'}
                    </Text>
                    {sets.map((s, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: sets dans l'ordre
                      <View key={i} style={styles.inline}>
                        <Text style={styles.meta}>Set {i + 1}</Text>
                        <View style={styles.grow}>
                          <Field
                            label="Paire A"
                            value={s.a}
                            keyboardType="number-pad"
                            onChangeText={(v) =>
                              setSets(sets.map((x, j) => (j === i ? { ...x, a: v } : x)))
                            }
                          />
                        </View>
                        <View style={styles.grow}>
                          <Field
                            label="Paire B"
                            value={s.b}
                            keyboardType="number-pad"
                            onChangeText={(v) =>
                              setSets(sets.map((x, j) => (j === i ? { ...x, b: v } : x)))
                            }
                          />
                        </View>
                      </View>
                    ))}
                    {sets.length < 3 ? (
                      <Button
                        label="+ set"
                        variant="discret"
                        onPress={() => setSets([...sets, { a: '', b: '' }])}
                      />
                    ) : null}
                    {check && !check.ok ? <Text style={styles.error}>{check.error}</Text> : null}
                    <Button
                      label="Envoyer le score"
                      onPress={() => send(score)}
                      disabled={!check?.ok}
                    />
                  </>
                ) : null}
              </>
            )}
            {info ? <Text style={styles.big}>{info}</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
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
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  grow: { flex: 1 },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
