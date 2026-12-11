import { Button, colors, fonts, rules } from '@padelja/design-system'
import { type Review, review } from '@padelja/scheduler'
import type { ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { printHtml } from '@/lib/print'

const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—'
const esc = (s: string) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c)

/** Lignes du bilan, communes à l'écran et au PDF. */
function sections(r: Review, view: ScheduleView): [string, string[]][] {
  const court = new Map(view.courts.map((c) => [c.id, c.name]))
  return [
    [
      'Horaires',
      [
        `Prévu : ${hhmm(r.planned.start)} → ${hhmm(r.planned.end)}`,
        `Réel : ${hhmm(r.real.start)} → ${hhmm(r.real.end)}`,
      ],
    ],
    [
      'Matchs',
      [
        `${r.matches.played} joués sur ${r.matches.total}`,
        `${r.matches.walkovers} W.O. ou abandon${r.matches.walkovers > 1 ? 's' : ''} · ${r.matches.notPlayed} non disputé${r.matches.notPlayed > 1 ? 's' : ''}`,
        ...view.durations.map(
          (d) =>
            `Format ${d.format} : ${d.realMin ?? '—'} min réelles pour ${d.defaultMin} prévues (${d.samples} match${d.samples > 1 ? 's' : ''})`,
        ),
      ],
    ],
    [
      'Attente des paires',
      [
        `Moyenne ${r.waiting.avgMin} min · maximum ${r.waiting.maxMin} min`,
        ...r.waiting.longest.map((w) => `${w.team} : ${w.min} min`),
      ],
    ],
    [
      'Retards au lancement (plus de 10 min)',
      [
        `${r.late.count} match${r.late.count > 1 ? 's' : ''}${r.late.count ? `, ${r.late.avgMin} min en moyenne` : ''}`,
        ...r.late.worst.map((d) => `${d.label} : +${d.min} min`),
      ],
    ],
    [
      'Occupation des pistes',
      r.courts.map(
        (c) =>
          `${court.get(c.courtId) ?? c.courtId} : ${Math.round(c.rate * 100)} % (${c.busyMin} min)`,
      ),
    ],
  ]
}

/** Bilan du tournoi (PJA-92) : recalculé depuis les horodatages des matchs, imprimable en PDF. */
export default function ReviewScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<ScheduleView | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const p = { params: { path: { tournamentId: id } } }
    const [res, t] = await Promise.all([
      api.GET('/tournaments/{tournamentId}/schedule', p),
      api.GET('/tournaments/{tournamentId}', p),
    ])
    if (res.data) setView(res.data)
    else setError(errorMessage(res.error))
    if (t.data) setName(t.data.name)
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  const r = view
    ? review(
        view.matches,
        view.courts.map((c) => c.id),
      )
    : null
  const blocks = r && view ? sections(r, view) : []
  const pdf = () =>
    printHtml(
      `<html><head><meta charset="utf-8"><title>Bilan ${esc(name)}</title><style>body{font-family:monospace;padding:24px}h1{font-family:sans-serif}h2{margin-top:20px;border-bottom:2px solid #111}</style></head><body><h1>Bilan · ${esc(name)}</h1>${blocks
        .map(
          ([h, lines]) => `<h2>${esc(h)}</h2>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}`,
        )
        .join('')}</body></html>`,
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>APRÈS LE TOURNOI</Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Bilan</Text>
          <Text style={styles.meta}>{name}</Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {blocks.map(([h, lines]) => (
            <View key={h} style={styles.card}>
              <Text style={styles.section}>{h.toUpperCase()}</Text>
              {lines.map((l) => (
                <Text key={l} style={styles.line}>
                  {l}
                </Text>
              ))}
            </View>
          ))}
          {r ? <Button label="Bilan en PDF" onPress={pdf} /> : null}
          <Button
            label="Retour au tournoi"
            variant="discret"
            onPress={() => router.replace({ pathname: '/tournoi/[id]', params: { id } })}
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
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 4 },
  section: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  line: { fontFamily: fonts.mono, fontSize: 14, color: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
