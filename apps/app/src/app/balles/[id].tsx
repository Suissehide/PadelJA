import {
  Button,
  Card,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Label,
  Meta,
  Title,
} from '@padelja/design-system'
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
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>MATÉRIEL</Kicker>
          <Title style={desktop && deskScreen.title}>Balles</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {error ? <ErrorText>{error}</ErrorText> : null}
          {balls ? (
            <Card>
              <Text style={styles.name}>
                {balls.opened} / {balls.estimate} boîtes
              </Text>
              <Meta>
                Ouvertes / estimation réglementaire (3 balles neuves par boîte, cahier des charges
                FFT)
                {balls.costCents === null ? '' : ` · coût ${euros(balls.costCents)}`}
              </Meta>
              {balls.events.map((e) => (
                <Meta key={e.eventId}>
                  {e.label} : {e.opened} ouverte(s), {e.estimate} prévue(s)
                </Meta>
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
            </Card>
          ) : null}
          <Text style={styles.section}>BOÎTES OUVERTES PAR MATCH</Text>
          {matches.map((m) => (
            <Card key={m.id} style={styles.row}>
              <View style={styles.grow}>
                <Label>
                  {m.eventLabel} · {m.label}
                </Label>
                <Meta numberOfLines={1}>
                  {m.teamA} — {m.teamB}
                </Meta>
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
            </Card>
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
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  price: { width: 180 },
})
