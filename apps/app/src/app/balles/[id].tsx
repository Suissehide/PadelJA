import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { BallsView, ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'

const euros = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`

/** Suivi des balles (PJA-93) : estimation selon le cahier des charges FFT, boîtes ouvertes par match, coût. */
export default function BallsScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [balls, setBalls] = useState<BallsView | null>(null)
  const [plan, setPlan] = useState<ScheduleView | null>(null)
  const [price, setPrice] = useState('')
  const [error, setError] = useState<string | null>(null)
  const path = { tournamentId: id }

  const load = useCallback(async () => {
    const [b, s] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/balls', { params: { path: { tournamentId: id } } }),
      api.GET('/tournaments/{tournamentId}/schedule', { params: { path: { tournamentId: id } } }),
    ])
    if (!b.data || !s.data) return setError(errorMessage((b.error ?? s.error) as never))
    setBalls(b.data)
    setPlan(s.data)
    setPrice(
      b.data.priceCents === null ? '' : (b.data.priceCents / 100).toFixed(2).replace('.', ','),
    )
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useLive(id, 'ja', load)

  async function setCount(matchId: string, count: number) {
    if (count < 0) return
    const res = await api.PUT('/tournaments/{tournamentId}/matches/{matchId}/balls', {
      params: { path: { ...path, matchId } },
      body: { count },
    })
    if (!res.data) return setError(errorMessage(res.error as never))
    setError(null)
    load()
  }

  async function savePrice() {
    const n = Number(price.replace(',', '.'))
    const res = await api.PUT('/tournaments/{tournamentId}/balls/price', {
      params: { path },
      body: { priceCents: price.trim() && Number.isFinite(n) ? Math.round(n * 100) : null },
    })
    if (!res.data) return setError(errorMessage(res.error as never))
    setBalls(res.data)
  }

  const matches = (plan?.matches ?? []).filter((m) => m.teamA && m.teamB && m.status !== 'WALKOVER')

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>MATÉRIEL</Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Balles</Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {balls ? (
            <View style={styles.card}>
              <Text style={styles.name}>
                {balls.opened} / {balls.estimate} boîtes
              </Text>
              <Text style={styles.meta}>
                Ouvertes / estimation réglementaire (3 balles neuves par boîte, cahier des charges
                FFT)
                {balls.costCents === null ? '' : ` · coût ${euros(balls.costCents)}`}
              </Text>
              {balls.events.map((e) => (
                <Text key={e.eventId} style={styles.meta}>
                  {e.label} : {e.opened} ouverte(s), {e.estimate} prévue(s)
                </Text>
              ))}
              <View style={styles.inline}>
                <View style={styles.price}>
                  <Field
                    label="Prix d'une boîte (€)"
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="decimal-pad"
                  />
                </View>
                <Button label="Enregistrer" variant="discret" onPress={savePrice} />
              </View>
            </View>
          ) : null}
          <Text style={styles.section}>BOÎTES OUVERTES PAR MATCH</Text>
          {matches.map((m) => (
            <View key={m.id} style={[styles.card, styles.row]}>
              <View style={styles.grow}>
                <Text style={styles.label}>
                  {m.eventLabel} · {m.label}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {m.teamA} — {m.teamB}
                </Text>
              </View>
              <Button
                label="−"
                variant="discret"
                onPress={() => setCount(m.id, (m.ballBoxes ?? 0) - 1)}
              />
              <Text style={styles.name} accessibilityLabel={`${m.ballBoxes ?? 0} boîtes`}>
                {m.ballBoxes ?? 0}
              </Text>
              <Button label="+1 boîte" onPress={() => setCount(m.id, (m.ballBoxes ?? 0) + 1)} />
            </View>
          ))}
          <Button
            label="Retour au planning"
            variant="discret"
            onPress={() => router.replace({ pathname: '/planning/[id]', params: { id } })}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 10, maxWidth: 720, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  price: { width: 180 },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
