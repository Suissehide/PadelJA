import { Button, colors, fonts } from '@padelja/design-system'
import type { PublicConvocation } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'
import { subscribedToken, subscribePush, unsubscribePush } from '@/lib/push'

const paris = { timeZone: 'Europe/Paris' } as const

/**
 * Page « ma paire » (lien de la convocation, sans compte) : prochain match, piste, heure et adversaires
 * mis à jour en direct, puis les matchs déjà joués. L'ouverture vaut accusé de lecture.
 */
export default function MaPairePage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [c, setC] = useState<PublicConvocation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pushOn, setPushOn] = useState(false)
  /** Réponse à la convocation (PJA-120), vue du JA en direct. */
  const respond = async (response: 'CONFIRMED' | 'DECLINED') => {
    const res = await api.POST('/public/convocations/{id}/response', {
      params: { path: { id } },
      body: { response },
    })
    if (res.data) setC(res.data)
    else setError(errorMessage(res.error))
  }
  const [pushInfo, setPushInfo] = useState<string | null>(null)
  const load = useCallback(async () => {
    const res = await api.GET('/public/convocations/{id}', { params: { path: { id } } })
    if (res.data) setC(res.data)
    else setError(errorMessage(res.error))
  }, [id])
  useEffect(() => {
    load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(c?.tournamentId, 'public', load)
  useEffect(() => {
    subscribedToken(id).then((t) => setPushOn(!!t))
  }, [id])

  async function togglePush() {
    if (pushOn) {
      await unsubscribePush(id)
      setPushOn(false)
      return setPushInfo('Tu ne seras plus prévenu sur ce téléphone.')
    }
    const problem = await subscribePush(id)
    setPushOn(!problem)
    setPushInfo(problem ?? 'Tu seras prévenu à l’appel de ton match et si l’horaire change.')
  }
  const n = c?.next

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {c ? (
          <>
            <View style={styles.head}>
              <Text style={styles.kickerPlain}>
                {c.tournament.toUpperCase()} · {c.eventLabel}
              </Text>
              <Text style={styles.teamTitle}>{c.team}</Text>
            </View>
            {n ? (
              <View style={styles.hero}>
                <Text style={styles.heroKicker}>
                  {n.status === 'IN_PROGRESS' ? '● EN JEU' : 'PROCHAIN'} · {n.label.toUpperCase()}
                </Text>
                <View style={styles.heroRow}>
                  <Text style={styles.heroTime}>
                    {n.status === 'IN_PROGRESS'
                      ? 'En jeu'
                      : n.scheduledAt
                        ? new Date(n.scheduledAt).toLocaleTimeString('fr-FR', {
                            ...paris,
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'À venir'}
                  </Text>
                  {n.court ? (
                    <Text style={styles.heroCourt}>{n.court.replace(/^piste\s*/i, 'P')}</Text>
                  ) : null}
                </View>
                <Text style={styles.heroOpp}>× {n.opponent ?? 'adversaire à venir'}</Text>
              </View>
            ) : (
              <Text style={[styles.big, styles.pad]}>Plus de match à jouer</Text>
            )}
            {n?.scheduledAt ? (
              <Text style={styles.band}>
                {new Date(n.scheduledAt).toLocaleDateString('fr-FR', {
                  ...paris,
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                {' · table du JA 15 min avant'}
              </Text>
            ) : null}
            <View style={styles.body}>
              {n?.changed ? (
                <Text style={styles.error}>Horaire modifié depuis ta convocation</Text>
              ) : null}
              {n ? (
                <>
                  {c.response ? (
                    <Text style={styles.big}>
                      {c.response === 'CONFIRMED'
                        ? 'Présence confirmée'
                        : 'Indisponibilité signalée au JA'}
                    </Text>
                  ) : null}
                  <View style={styles.answers}>
                    <Button
                      label="Je confirme"
                      variant={c.response === 'CONFIRMED' ? 'noir' : 'contour'}
                      onPress={() => respond('CONFIRMED')}
                    />
                    <Button
                      label="Je ne peux pas"
                      variant={c.response === 'DECLINED' ? 'noir' : 'discret'}
                      onPress={() => respond('DECLINED')}
                    />
                  </View>
                </>
              ) : null}
              {c.played.length ? <Text style={styles.section}>Parcours</Text> : null}
              {c.played.map((p, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: liste dans l'ordre du jour
                <View key={i} style={styles.row}>
                  <Text style={[styles.result, !p.won && styles.resultLost]}>
                    {p.won ? 'V' : 'D'}
                  </Text>
                  <View style={styles.grow}>
                    <Text style={styles.meta}>{p.label}</Text>
                    <Text style={styles.opp}>{p.opponent}</Text>
                  </View>
                  <Text style={styles.score}>{p.score}</Text>
                </View>
              ))}
              {n ? (
                <Button
                  label={pushOn ? 'Ne plus me prévenir' : 'Me prévenir à l’appel du match'}
                  variant={pushOn ? 'discret' : 'contour'}
                  onPress={togglePush}
                />
              ) : null}
              {pushInfo ? <Text style={styles.meta}>{pushInfo}</Text> : null}
            </View>
            <View style={styles.tabs}>
              <Text style={[styles.tab, styles.tabOn]}>MA PAIRE</Text>
              <Link href={{ pathname: '/t/[code]', params: { code: c.code } }} style={styles.tab}>
                ORDRE DE JEU
              </Link>
              <Link
                href={{ pathname: '/t/[code]', params: { code: c.code } }}
                style={[styles.tab, styles.tabLast]}
              >
                TABLEAUX
              </Link>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { paddingBottom: 0, maxWidth: 520, width: '100%', alignSelf: 'center' },
  head: { padding: 20, paddingBottom: 12, gap: 4, borderBottomWidth: 4, borderColor: colors.encre },
  kickerPlain: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  teamTitle: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 48,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  hero: { backgroundColor: colors.piste, padding: 20, gap: 4 },
  heroKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroTime: {
    fontFamily: fonts.display,
    fontSize: 104,
    lineHeight: 108,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  heroCourt: { fontFamily: fonts.display, fontSize: 72, lineHeight: 92, color: colors.blanc },
  heroOpp: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  band: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    textTransform: 'uppercase',
  },
  body: { padding: 20, gap: 12 },
  pad: { padding: 20 },
  section: {
    fontFamily: fonts.display,
    fontSize: 28,
    color: colors.encre,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  grow: { flex: 1 },
  result: { fontFamily: fonts.display, fontSize: 36, color: colors.piste, width: 28 },
  resultLost: { color: colors.grisTexte },
  opp: { fontFamily: fonts.display, fontSize: 20, color: colors.encre, textTransform: 'uppercase' },
  score: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  tabs: { flexDirection: 'row', borderTopWidth: 1.5, borderColor: colors.encre, marginTop: 12 },
  tab: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 16,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.encre,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
  },
  tabLast: { borderRightWidth: 0 },
  tabOn: { backgroundColor: colors.encre, color: colors.blanc },
  error: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})
