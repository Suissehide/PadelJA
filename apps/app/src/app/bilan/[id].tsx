import {
  Button,
  Card,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  Title,
  useToastError,
} from '@padelja/design-system'
import { type Review, review } from '@padelja/scheduler'
import type { ScheduleView } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { printHtml } from '@/lib/print'

const hhmm = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' }) : '—'
const esc = (s: string) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c)

/** Lignes du bilan, communes à l'écran et au PDF. */
function sections(r: Review, view: ScheduleView): [string, string[]][] {
  const court = new Map(view.courts.map((c) => [c.id, c.name]))
  return [
    [
      tr('bilan.horaires'),
      [
        tr('bilan.prevu', { start: hhmm(r.planned.start), end: hhmm(r.planned.end) }),
        tr('bilan.reel', { start: hhmm(r.real.start), end: hhmm(r.real.end) }),
      ],
    ],
    [
      tr('ja.matchs'),
      [
        tr('bilan.jouesSur', { played: r.matches.played, total: r.matches.total }),
        `${tr.n('bilan.wOOuAbandon', r.matches.walkovers)} · ${tr.n('bilan.nonDispute', r.matches.notPlayed)}`,
        ...view.durations.map((d) =>
          tr.n('bilan.formatMinReellesPour', d.samples, {
            format: d.format,
            realMin: d.realMin ?? '—',
            defaultMin: d.defaultMin,
          }),
        ),
      ],
    ],
    [
      tr('bilan.attentePaires'),
      [
        tr('bilan.moyenneMinMaximumMin', { avgMin: r.waiting.avgMin, maxMin: r.waiting.maxMin }),
        ...r.waiting.longest.map((w) => `${w.team} : ${w.min} min`),
      ],
    ],
    [
      tr('bilan.retardsLancementPlus10'),
      [
        tr.n('bilan.match', r.late.count, {
          average: r.late.count ? tr('bilan.minMoyenne', { avgMin: r.late.avgMin }) : '',
        }),
        ...r.late.worst.map((d) => `${tr.label(d.label)} : +${d.min} min`),
      ],
    ],
    [
      tr('bilan.occupationPistes'),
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
  const [, setError] = useToastError()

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
      `<html><head><meta charset="utf-8"><title>${esc(tr('bilan.titre', { name }))}</title><style>body{font-family:monospace;padding:24px}h1{font-family:sans-serif}h2{margin-top:20px;border-bottom:2px solid #111}</style></head><body><h1>${esc(tr('bilan.titre', { name }))}</h1>${blocks
        .map(
          ([h, lines]) => `<h2>${esc(h)}</h2>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}`,
        )
        .join('')}</body></html>`,
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{tr('bilan.apresTournoi')}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('ja.bilan')}</Title>
          <Meta>{name}</Meta>
        </Header>
        <DeskBody desktop={desktop}>
          {blocks.map(([h, lines]) => (
            <Card key={h}>
              <Text style={styles.section}>{h.toUpperCase()}</Text>
              {lines.map((l) => (
                <Text key={l} style={styles.line}>
                  {l}
                </Text>
              ))}
            </Card>
          ))}
          {r ? <Button label={tr('bilan.bilanPdf')} onPress={pdf} /> : null}
          <BackButton
            label={tr('ja.retourTournoi')}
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
  section: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  line: { fontFamily: fonts.mono, fontSize: 14, color: colors.encre },
})
