import { Button, colors, Field, fonts, rules, touch } from '@padelja/design-system'
import { type ConvocationTeam, ON_SITE_METHODS, PAYMENT_METHOD_LABELS } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { useLive } from '@/lib/live'
import { isQueued } from '@/lib/offline'
import { openWhatsApp } from '@/lib/whatsapp'

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString()

/** Pointage à l'accueil : qui est là pour le prochain tour, alerte de retard, relance et forfait (id = tournoi). */
export default function CheckInScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [teams, setTeams] = useState<ConvocationTeam[]>([])
  const [search, setSearch] = useState('')
  const [delay, setDelay] = useState('10')
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/convocations', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setTeams(res.data.teams)
  }, [id])
  useEffect(() => {
    load()
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(id, 'ja', load)

  async function toggle(t: ConvocationTeam, present: boolean) {
    const res = await api.POST('/tournaments/{tournamentId}/convocations/check-in', {
      params: { path: { tournamentId: id } },
      body: { teamId: t.teamId, present },
    })
    if (!res.data) return setError(errorMessage(res.error))
    if (!isQueued(res.data)) return setTeams(res.data.teams)
    // Hors ligne : affiché tout de suite, envoyé au retour du réseau
    const at = present ? new Date().toISOString() : null
    setTeams((all) => all.map((x) => (x.teamId === t.teamId ? { ...x, checkedInAt: at } : x)))
  }

  /** Encaissement du reste dû en un geste (PJA-58) ; hors ligne, mis en file comme le pointage. */
  async function cash(t: ConvocationTeam, method: (typeof ON_SITE_METHODS)[number]) {
    const res = await api.POST('/tournaments/{tournamentId}/payments/on-site', {
      params: { path: { tournamentId: id } },
      body: {
        teamId: t.teamId,
        method,
        clientRef: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      },
    })
    if (!res.response.ok) return setError(errorMessage(res.error))
    // 202 : hors ligne, encaissement en file ; affiché réglé tout de suite
    if (res.response.status !== 202) return load()
    setTeams((all) => all.map((x) => (x.teamId === t.teamId ? { ...x, dueCents: 0 } : x)))
  }

  async function forfeit(t: ConvocationTeam) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/forfeit', {
      params: { path: { tournamentId: id, eventId: t.eventId } },
      body: { teamId: t.teamId, justified: false, reason: 'Absente au pointage' },
    })
    if (!res.data) return setError(errorMessage(res.error))
    load()
  }

  const waiting = teams.filter((t) => t.match)
  const present = (t: ConvocationTeam) =>
    // Pointage valable pour la journée en cours
    !!(t.checkedInAt && sameDay(t.checkedInAt, new Date(now).toISOString()))
  const late = (t: ConvocationTeam) =>
    !present(t) && !!t.match && now > Date.parse(t.match.scheduledAt) + Number(delay || 0) * 60_000
  // Prochain tour : le plus tôt des créneaux où une paire n'est pas encore pointée
  const next = waiting
    .filter((t) => !present(t))
    .map((t) => t.match?.scheduledAt ?? '')
    .sort()[0]
  const round = waiting.filter((t) => t.match?.scheduledAt === next)
  const q = search.trim().toLowerCase()
  const shown = waiting
    .filter((t) => !q || t.team.toLowerCase().includes(q))
    .sort((a, b) => (a.match?.scheduledAt ?? '').localeCompare(b.match?.scheduledAt ?? ''))

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {next ? `PROCHAIN TOUR ${hhmm(next)} · ` : ''}
            {round.filter(present).length} PRÉSENTES · {round.filter((t) => !present(t)).length}{' '}
            ATTENDUES · {waiting.filter(late).length} EN RETARD
          </Text>
          <View style={styles.titleRow}>
            <Text style={[styles.title, desktop && deskScreen.title]}>Pointage</Text>
            {round.length ? (
              <Text style={styles.count}>
                {round.filter(present).length}/{round.length}
              </Text>
            ) : null}
          </View>
        </View>
        <DeskBody desktop={desktop}>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Rechercher une paire"
                value={search}
                onChangeText={setSearch}
                autoCapitalize="characters"
              />
            </View>
            <View style={styles.small}>
              <Field
                label="Alerte (min)"
                value={delay}
                onChangeText={setDelay}
                keyboardType="number-pad"
              />
            </View>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {shown.map((t) => {
            const ok = present(t)
            const isLate = late(t)
            return (
              <View key={t.teamId} style={[styles.row, isLate && styles.rowLate]}>
                <View style={styles.top}>
                  <View style={styles.grow}>
                    <Text style={styles.meta}>
                      {t.match ? `${t.match.court ?? '—'} · ${hhmm(t.match.scheduledAt)} · ` : ''}
                      {t.eventLabel}
                    </Text>
                    <Text style={styles.label}>{t.team}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ok }}
                    accessibilityLabel={`Présente : ${t.team}`}
                    testID={`pointage-${t.teamId}`}
                    onPress={() => toggle(t, !ok)}
                    style={styles.checks}
                  >
                    {t.team.split('/').map((name) => (
                      <View key={name} style={[styles.check, ok && styles.checkOn]}>
                        <Text style={[styles.checkText, ok && styles.checkTextOn]}>
                          {name.trim().charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    ))}
                  </Pressable>
                </View>
                {isLate && t.match ? (
                  <View style={styles.cash}>
                    <Text style={[styles.error, styles.grow]}>
                      Absente à l’heure de convocation
                    </Text>
                    <Button
                      label="Relancer"
                      variant="contour"
                      onPress={() =>
                        openWhatsApp(
                          t.phone,
                          `Vous êtes attendus à l’accueil pour votre match de ${hhmm(t.match?.scheduledAt ?? '')}.`,
                        )
                      }
                    />
                    <Button label="Forfait" variant="discret" onPress={() => forfeit(t)} />
                  </View>
                ) : null}
                {t.dueCents > 0 ? (
                  <View style={styles.cash}>
                    <Text style={styles.error}>
                      Reste{' '}
                      {(t.dueCents / 100).toLocaleString('fr-FR', {
                        style: 'currency',
                        currency: 'EUR',
                      })}
                    </Text>
                    {ON_SITE_METHODS.map((m) => (
                      <Button
                        key={m}
                        label={PAYMENT_METHOD_LABELS[m] ?? m}
                        variant="contour"
                        onPress={() => cash(t, m)}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            )
          })}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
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
    lineHeight: 60,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  count: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: colors.piste },
  checks: { flexDirection: 'row', gap: 6 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1, gap: 2 },
  small: { width: 120 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: {
    gap: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 12,
  },
  rowLate: { borderLeftWidth: 4, borderLeftColor: colors.alerte, paddingLeft: 8 },
  check: {
    width: touch,
    height: touch,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.piste, borderColor: colors.piste },
  checkText: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  checkTextOn: { color: colors.papier },
  actions: { gap: 6 },
  cash: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  label: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
