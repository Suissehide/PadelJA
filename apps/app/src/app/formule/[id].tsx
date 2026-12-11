import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import { type FormatSuggestion, suggestFormats } from '@padelja/fft-rules'
import type { TournamentDetail } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const hours = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`

/** Choix de la formule : formules possibles, heure de fin estimée, matchs garantis par paire. */
export default function FormatScreen() {
  const desktop = useDesktop()
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [teams, setTeams] = useState('')
  const [courts, setCourts] = useState('')
  const [sort, setSort] = useState<'end' | 'matches'>('end')
  const [error, setError] = useState<string | null>(null)
  const event = tournament?.events.find((e) => e.id === id)

  useEffect(() => {
    ;(async () => {
      const [t, regs] = await Promise.all([
        api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
        api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
          params: { path: { tournamentId, eventId: id } },
        }),
      ])
      if (!t.data) return setError(errorMessage(t.error))
      setTournament(t.data)
      const entered = regs.data?.registrations.filter(
        (r) => r.status === 'CONFIRMED' || r.status === 'WILDCARD',
      ).length
      setTeams(String(entered || t.data.events.find((e) => e.id === id)?.maxTeams || 16))
      setCourts(String(t.data.courtIds.length || 4))
    })()
  }, [tournamentId, id])

  const start = tournament ? minutes(tournament.dayStartsAt) : 0
  const list = useMemo(() => {
    if (!tournament || !event || Number(teams) < 3 || Number(courts) < 1) return []
    const all = suggestFormats({
      teams: Math.min(Number(teams), 64),
      courts: Number(courts),
      windowMin: minutes(tournament.dayEndsAt) - minutes(tournament.dayStartsAt),
      matchFormat: event.matchFormat,
    })
    return all.sort(
      (a, b) =>
        Number(b.fits && b.meetsMinimum) - Number(a.fits && a.meetsMinimum) ||
        (sort === 'end'
          ? a.durationMin - b.durationMin
          : b.minMatches - a.minMatches || a.durationMin - b.durationMin),
    )
  }, [tournament, event, teams, courts, sort])

  async function choose(f: FormatSuggestion) {
    const res = await api.PATCH('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path: { tournamentId, eventId: id } },
      body: { drawFormat: f.id },
    })
    if (!res.data) return setError(errorMessage(res.error))
    router.replace({ pathname: '/epreuve/[id]', params: { id, tournamentId } })
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>ÉPREUVE · FORMULE</Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>FORMULE</Text>
          <Text style={styles.meta}>
            {tournament
              ? `Journée ${tournament.dayStartsAt} → ${tournament.dayEndsAt} · format ${event?.matchFormat ?? ''} · durées et repos FFT`
              : (error ?? 'Chargement…')}
          </Text>
        </View>
        <DeskBody desktop={desktop}>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Paires"
                value={teams}
                onChangeText={setTeams}
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.grow}>
              <Field
                label="Pistes"
                value={courts}
                onChangeText={setCourts}
                keyboardType="number-pad"
              />
            </View>
          </View>
          <Choices
            options={[
              { value: 'end', label: 'Fin la plus tôt' },
              { value: 'matches', label: 'Plus de matchs' },
            ]}
            value={sort}
            onChange={setSort}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {list.map((f) => {
            const ok = f.fits && f.meetsMinimum
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                onPress={() => choose(f)}
                style={[styles.row, !ok && styles.dim, event?.drawFormat === f.id && styles.chosen]}
              >
                <View style={styles.grow}>
                  <Text style={styles.name}>{f.label}</Text>
                  <Text style={styles.meta}>
                    {f.matches} matchs · {f.minMatches} garantis par paire
                    {f.meetsMinimum ? '' : ' · sous le minimum FFT'}
                    {f.fits ? '' : ' · dépasse les horaires'}
                    {event?.drawFormat === f.id ? ' · choisie' : ''}
                  </Text>
                </View>
                <View style={styles.right}>
                  <Text style={[styles.big, !f.fits && styles.alert]}>
                    {clock(start + f.durationMin)}
                  </Text>
                  <Text style={styles.meta}>{hours(f.durationMin)}</Text>
                </View>
              </Pressable>
            )
          })}
          <Button
            label="Retour à l’épreuve"
            variant="discret"
            onPress={() =>
              router.replace({ pathname: '/epreuve/[id]', params: { id, tournamentId } })
            }
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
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
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  dim: { opacity: 0.45 },
  chosen: { backgroundColor: colors.blanc },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  right: { alignItems: 'flex-end' },
  big: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  alert: { color: colors.alerte },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
