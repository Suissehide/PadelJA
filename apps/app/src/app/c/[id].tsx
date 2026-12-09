import { Button, colors, fonts, rules } from '@padelja/design-system'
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
            <Text style={styles.kicker}>
              {c.tournament.toUpperCase()} · {c.eventLabel} · {c.team}
            </Text>
            {n?.status === 'IN_PROGRESS' ? (
              <Text style={styles.title}>En jeu</Text>
            ) : n?.scheduledAt ? (
              <Text style={styles.title}>
                {new Date(n.scheduledAt).toLocaleTimeString('fr-FR', {
                  ...paris,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            ) : (
              <Text style={styles.big}>{n ? 'Horaire à venir' : 'Plus de match à jouer'}</Text>
            )}
            {n?.changed ? (
              <Text style={styles.error}>Horaire modifié depuis ta convocation</Text>
            ) : null}
            {n?.scheduledAt ? (
              <Text style={styles.big}>
                {new Date(n.scheduledAt).toLocaleDateString('fr-FR', {
                  ...paris,
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
            ) : null}
            {n ? (
              <>
                <Text style={styles.big}>{n.court ?? 'Piste annoncée au club'}</Text>
                <Text style={styles.meta}>
                  {n.label}
                  {n.opponent ? ` contre ${n.opponent}` : ' · adversaire à venir'}
                </Text>
                <Text style={styles.meta}>Présente-toi au JA 15 min avant. Bonne partie !</Text>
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
            {c.played.length ? <Text style={styles.kicker}>DÉJÀ JOUÉ</Text> : null}
            {c.played.map((p, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: liste dans l'ordre du jour
              <View key={i} style={styles.row}>
                <Text style={styles.meta}>
                  {p.label} · {p.opponent}
                </Text>
                <Text style={p.won ? styles.big : styles.meta}>
                  {p.won ? 'Gagné' : 'Perdu'} {p.score}
                </Text>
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
            <Link href={{ pathname: '/t/[code]', params: { code: c.code } }} style={styles.link}>
              Tout le tournoi (ordre de jeu, tableaux)
            </Link>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 10, maxWidth: 520, width: '100%', alignSelf: 'center' },
  kicker: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  title: { fontFamily: fonts.display, fontSize: 96, color: colors.encre },
  big: {
    fontFamily: fonts.monoMedium,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'capitalize',
  },
  meta: { fontFamily: fonts.mono, fontSize: 14, color: colors.grisTexte },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})
