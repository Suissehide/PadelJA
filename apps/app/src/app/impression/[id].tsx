import {
  Button,
  Checkbox,
  colors,
  Header,
  Kicker,
  Meta,
  Title,
  useToastError,
} from '@padelja/design-system'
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
import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { getLocale, localeTag, tr } from '@/lib/i18n'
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
<p class="k">${esc(tr.label(s.eventLabel))} · ${esc(tr.label(s.label))}</p>
<p>A · ${esc(s.teamA)}</p><p>B · ${esc(s.teamB)}</p>
<p class="k">${s.scheduledAt ? new Date(s.scheduledAt).toLocaleString(localeTag(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''} ${esc(tr.label(s.court))}</p>
<p class="k">${tr('impression.finMatch')}</p>
<p>${tr('impression.score')}</p></div></div>`,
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
  {
    key: 'rankings',
    get label() {
      return tr('impression.classementsJoueurs')
    },
  },
  {
    key: 'scores',
    get label() {
      return tr('impression.scores')
    },
  },
  {
    key: 'blank',
    get label() {
      return tr('impression.versionViergeAffichageAvant')
    },
  },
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
  const [, setError] = useToastError()
  const path = { tournamentId, eventId: id }

  /** Feuilles de match avec QR (PJA-62) : les joueurs saisissent eux-mêmes le score. */
  async function sheets() {
    const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/score-sheets', {
      params: { path },
    })
    if (!res.data) return setError(errorMessage(res.error))
    if (!res.data.length) return setError(tr('impression.aucunMatchJouerAvec'))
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
      return printHtml(registrationsHtml(title, regs.data.registrations, options, getLocale()))
    if (kind === 'draw') {
      const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/draw', {
        params: { path },
      })
      if (!res.data) return setError(errorMessage(res.error))
      return printHtml(drawHtml(title, res.data, labels, options, getLocale()))
    }
    if (kind === 'pools') {
      const res = await api.GET('/tournaments/{tournamentId}/events/{eventId}/pools', {
        params: { path },
      })
      if (!res.data) return setError(errorMessage(res.error))
      return printHtml(poolsHtml(title, res.data, labels, options, getLocale()))
    }
    const res = await api.GET('/tournaments/{tournamentId}/ranking', {
      params: { path: { tournamentId } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    return printHtml(
      rankingHtml(
        t.data.name,
        {
          ...res.data,
          events: res.data.events.filter((e) => e.eventId === id),
        },
        getLocale(),
      ),
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{tr('impression.a4Pdf')}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('ja.imprimer')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {OPTIONS.map((o) => (
            <Checkbox
              key={o.key}
              checked={options[o.key]}
              onChange={(v) => setOptions({ ...options, [o.key]: v })}
              label={o.label}
            />
          ))}
          <Button
            label={tr('ja.listeInscrits')}
            variant="contour"
            onPress={() => run('registrations')}
          />
          <Button label={tr('ja.tableau')} variant="contour" onPress={() => run('draw')} />
          <Button
            label={tr('impression.feuillesPoule')}
            variant="contour"
            onPress={() => run('pools')}
          />
          <Button
            label={tr('impression.classementFinal')}
            variant="contour"
            onPress={() => run('ranking')}
          />
          <Button
            label={tr('impression.feuillesMatchQrScore')}
            variant="contour"
            onPress={sheets}
          />
          <Meta>{tr('impression.nomsMoins15Ans')}</Meta>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
})
