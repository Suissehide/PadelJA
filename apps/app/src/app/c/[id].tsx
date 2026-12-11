import {
  BottomNav,
  Button,
  colors,
  ErrorText,
  fonts,
  Kicker,
  Label,
  Meta,
  NextMatchCard,
  ResultRow,
  Title,
} from '@padelja/design-system'
import type { PublicConvocation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { desk } from '@/components/Desk'
import { PublicBand, usePublicLive } from '@/components/PublicBand'
import { useDesktop } from '@/components/WebShell'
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
  const desktop = useDesktop()
  const { view } = usePublicLive(desktop ? c?.code : undefined)
  const nextTime =
    n?.status === 'IN_PROGRESS'
      ? 'En jeu'
      : n?.scheduledAt
        ? new Date(n.scheduledAt).toLocaleTimeString('fr-FR', {
            ...paris,
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'À venir'

  if (desktop && c)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        {view ? <PublicBand view={view} tab={null} /> : null}
        <View style={desk.columns}>
          <View style={[desk.main, styles.deskMain]}>
            {error ? <ErrorText>{error}</ErrorText> : null}
            <Kicker>
              MA PAIRE · {c.eventLabel} · {c.tournament.toUpperCase()}
            </Kicker>
            <Title style={styles.deskTeam}>{c.team}</Title>
            {n ? (
              <NextMatchCard
                kicker={`${n.status === 'IN_PROGRESS' ? '● En jeu' : 'Prochain match'} · ${n.label}`}
                time={nextTime}
                court={n.court?.replace(/^piste\s*/i, 'P')}
                opponent={`Contre ${n.opponent ?? 'adversaire à venir'}`}
                note={
                  n.changed
                    ? 'Horaire modifié depuis ta convocation'
                    : 'Rendez-vous à la table du JA 15 min avant'
                }
              />
            ) : (
              <Label>Plus de match à jouer</Label>
            )}
            {n ? (
              <View style={styles.deskActions}>
                <View style={styles.grow}>
                  <Button
                    label={c.response === 'CONFIRMED' ? 'Présence confirmée' : 'Je confirme'}
                    onPress={() => respond('CONFIRMED')}
                  />
                </View>
                <View style={styles.grow}>
                  <Button
                    label={
                      c.response === 'DECLINED' ? 'Indisponibilité signalée' : 'Je ne peux pas'
                    }
                    variant="contour"
                    onPress={() => respond('DECLINED')}
                  />
                </View>
                <View style={styles.grow}>
                  <Button
                    label={pushOn ? 'Ne plus me prévenir' : 'Me prévenir à l’appel'}
                    variant="contour"
                    onPress={togglePush}
                  />
                </View>
              </View>
            ) : null}
            {pushInfo ? <Meta>{pushInfo}</Meta> : null}
          </View>
          <View style={desk.side}>
            <Text style={desk.h2}>Mon parcours</Text>
            {c.played.length ? null : <Meta>Pas encore de match joué.</Meta>}
            {c.played.map((p, i) => (
              <ResultRow
                // biome-ignore lint/suspicious/noArrayIndexKey: liste dans l'ordre du jour
                key={i}
                mark={p.won ? 'V' : 'D'}
                win={p.won}
                title={p.opponent ?? ''}
                meta={p.label}
                value={p.score}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <ErrorText>{error}</ErrorText> : null}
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
              {n?.changed ? <ErrorText>Horaire modifié depuis ta convocation</ErrorText> : null}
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
                    <Meta>{p.label}</Meta>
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
              {pushInfo ? <Meta>{pushInfo}</Meta> : null}
            </View>
            <BottomNav
              items={['Ma paire', 'Ordre de jeu', 'Tableaux']}
              active="Ma paire"
              onSelect={(label) =>
                label !== 'Ma paire' &&
                router.push({ pathname: '/t/[code]', params: { code: c.code } })
              }
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  deskPage: { flexGrow: 1 },
  deskMain: { padding: 32, gap: 16 },
  deskTeam: { fontSize: 72, lineHeight: 76 },
  deskActions: { flexDirection: 'row', gap: 12 },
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
})
