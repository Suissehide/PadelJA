import { colors, fonts, Kicker, Meta, rules } from '@padelja/design-system'
import { ANIMATION_FORMAT_LABELS, type Animation } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { useT } from '@/lib/i18n'

/** Classement en direct d'une animation (PJA-74), sans compte ; ?tv=1 pour l'écran du club. */
export default function PublicAnimation() {
  const tr = useT()
  const { code, tv } = useLocalSearchParams<{ code: string; tv?: string }>()
  const [a, setA] = useState<Animation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const big = tv === '1'

  useEffect(() => {
    const load = () =>
      api
        .GET('/public/animations/{code}', { params: { path: { code } } })
        .then((res) => (res.data ? setA(res.data) : setError(errorMessage(res.error))))
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [code])

  const name = (uid: string) => a?.units.find((u) => u.id === uid)?.name ?? uid
  const round = a?.rounds.at(-1)
  const f = big ? 1.8 : 1
  return (
    <ScrollView style={[styles.page, big && styles.dark]} contentContainerStyle={styles.content}>
      {a ? (
        <Head>
          <title>{tr('anim.pageTitle', { name: a.name })}</title>
        </Head>
      ) : null}
      {error ? <Meta>{error}</Meta> : null}
      {a ? (
        <>
          <Kicker style={big && styles.light}>
            {ANIMATION_FORMAT_LABELS[a.format].toUpperCase()} ·{' '}
            {a.finished ? tr('anim.finished') : tr('anim.round', { n: a.rounds.length })}
          </Kicker>
          <Text style={[styles.title, { fontSize: 40 * f }, big && styles.light]}>{a.name}</Text>
          <View style={[styles.columns, big && { flexDirection: 'row' }]}>
            <View style={styles.col}>
              <Text style={[styles.h2, big && styles.light]}>{tr('league.standings')}</Text>
              {a.standings.map((s, i) => (
                <Text key={s.id} style={[styles.row, { fontSize: 15 * f }, big && styles.light]}>
                  {i + 1}. {s.name} · {tr('player.points', { n: s.points })}
                </Text>
              ))}
            </View>
            {round && !a.finished ? (
              <View style={styles.col}>
                <Text style={[styles.h2, big && styles.light]}>
                  {tr('public.status.inProgress')}
                </Text>
                {round.matches.map((m) => (
                  <Text
                    key={m.court}
                    style={[styles.row, { fontSize: 15 * f }, big && styles.light]}
                  >
                    {tr('label.court', { n: m.court })} : {m.a.map(name).join(' + ')}{' '}
                    {m.scoreA ?? '–'} · {m.scoreB ?? '–'} {m.b.map(name).join(' + ')}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  dark: { backgroundColor: colors.encre },
  light: { color: colors.papier, borderColor: colors.papier },
  content: { padding: 24, gap: 12, width: '100%', maxWidth: 1400, alignSelf: 'center' },
  title: {
    fontFamily: fonts.display,
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
  },
  columns: { gap: 24 },
  col: { flex: 1, gap: 6 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  row: { fontFamily: fonts.monoMedium, color: colors.encre },
})
