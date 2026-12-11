import { Button, colors, fonts, rules } from '@padelja/design-system'
import {
  drawHtml,
  type PrintOptions,
  poolsHtml,
  rankingHtml,
  registrationsHtml,
  teamLabels,
} from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { printHtml } from '@/lib/print'

const esc = (v: string) =>
  v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

/** Quatre feuilles par page A4, chacune avec le QR de saisie du score. */
function scoreSheetsHtml(
  sheets: {
    label: string
    eventLabel: string
    teamA: string
    teamB: string
    court: string | null
    scheduledAt: string | null
    qr: string
  }[],
) {
  const cards = sheets
    .map(
      (s) => `<div class="card"><img src="${s.qr}" alt="QR"/><div>
<p class="k">${esc(s.eventLabel)} · ${esc(s.label)}</p>
<p>A · ${esc(s.teamA)}</p><p>B · ${esc(s.teamB)}</p>
<p class="k">${s.scheduledAt ? new Date(s.scheduledAt).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''} ${esc(s.court ?? '')}</p>
<p class="k">Fin du match : scannez, saisissez le score, l'adversaire confirme.</p>
<p>Score : ______ ______ ______</p></div></div>`,
    )
    .join('')
  return `<html><head><meta charset="utf-8"><style>
body{font-family:'IBM Plex Mono',monospace;margin:0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8mm;padding:10mm}
.card{display:flex;gap:4mm;border:2px solid #111;padding:4mm;break-inside:avoid;height:60mm}
.card img{width:38mm;height:38mm}.card p{margin:0 0 2mm;font-size:11px}.k{color:#555;font-size:9px!important}
</style></head><body><div class="grid">${cards}</div></body></html>`
}

const OPTIONS: { key: keyof PrintOptions; label: string }[] = [
  { key: 'rankings', label: 'Classements des joueurs' },
  { key: 'scores', label: 'Scores' },
  { key: 'blank', label: 'Version vierge (affichage avant le tournoi)' },
]

/** Impression A4 d'une épreuve : inscrits, tableau, poules, classement final (id = épreuve). */
export default function PrintScreen() {
  const desktop = useDesktop()
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
  const [options, setOptions] = useState<PrintOptions>({
    rankings: true,
    scores: true,
    blank: false,
  })
  const [error, setError] = useState<string | null>(null)
  const path = { tournamentId, eventId: id }

  /** Feuilles de match avec QR (PJA-62) : les joueurs saisissent eux-mêmes le score. */
  async function sheets() {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/score-sheets', {
      params: { path },
    })
    if (!res.data) return setError(errorMessage(res.error))
    if (!res.data.length) return setError('Aucun match à jouer avec ses deux paires connues.')
    setError(null)
    return printHtml(scoreSheetsHtml(res.data))
  }

  async function run(kind: 'registrations' | 'draw' | 'pools' | 'ranking') {
    setError(null)
    const [t, regs] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', { params: { path } }),
    ])
    if (!t.data || !regs.data) return setError(errorMessage(t.error ?? regs.error))
    const event = t.data.events.find((e) => e.id === id)
    const title = `${t.data.name} · ${event?.category ?? ''}`
    const labels = teamLabels(regs.data.registrations, options)
    if (kind === 'registrations')
      return printHtml(registrationsHtml(title, regs.data.registrations, options))
    if (kind === 'draw') {
      const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/draw', {
        params: { path },
      })
      if (!res.data) return setError(errorMessage(res.error))
      return printHtml(drawHtml(title, res.data, labels, options))
    }
    if (kind === 'pools') {
      const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/pools', {
        params: { path },
      })
      if (!res.data) return setError(errorMessage(res.error))
      return printHtml(poolsHtml(title, res.data, labels, options))
    }
    const res = await api.GET('/tournaments/{tournamentId}/ranking', {
      params: { path: { tournamentId } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    return printHtml(
      rankingHtml(t.data.name, {
        ...res.data,
        events: res.data.events.filter((e) => e.eventId === id),
      }),
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>A4 · PDF</Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Imprimer</Text>
        </View>
        <DeskBody desktop={desktop}>
          {OPTIONS.map((o) => (
            <Pressable
              key={o.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: options[o.key] }}
              onPress={() => setOptions({ ...options, [o.key]: !options[o.key] })}
              style={styles.option}
            >
              <Text style={styles.box}>{options[o.key] ? '■' : '□'}</Text>
              <Text style={styles.label}>{o.label}</Text>
            </Pressable>
          ))}
          <Button
            label="Liste des inscrits"
            variant="contour"
            onPress={() => run('registrations')}
          />
          <Button label="Tableau" variant="contour" onPress={() => run('draw')} />
          <Button label="Feuilles de poule" variant="contour" onPress={() => run('pools')} />
          <Button label="Classement final" variant="contour" onPress={() => run('ranking')} />
          <Button label="Feuilles de match (QR score)" variant="contour" onPress={sheets} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.meta}>Noms des moins de 15 ans réduits à « Prénom N. ».</Text>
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
  option: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 },
  box: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.encre },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  meta: { fontFamily: fonts.mono, fontSize: 12, color: colors.grisTexte },
})
