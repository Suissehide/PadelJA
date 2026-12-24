import { colors, fonts } from '@padelja/design-system'
import type { MessageKey, PublicLive } from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useT } from '@/lib/i18n'
import { type BoardCourt, type CourtTone, FILL, PlanBoard } from './ClubPlan'

type Match = PublicLive['matches'][number]
const surnames = (team?: string | null) =>
  (team ?? '?')
    .split('/')
    .map((p) => p.trim().split(' ').at(-1))
    .join(' / ')

/** Pistes du plan avec leur état en direct : en jeu, appelée, libre ou fermée. */
export function liveCourts(view: PublicLive): (BoardCourt & { match?: Match })[] {
  return (view.courtMap ?? []).map((c) => {
    const playing = view.matches.find((m) => m.court === c.name && m.status === 'IN_PROGRESS')
    const called = view.matches.find((m) => m.court === c.name && m.status === 'CALLED')
    const match = playing ?? called
    const tone: CourtTone = !c.active ? 'closed' : playing ? 'playing' : called ? 'called' : 'free'
    return {
      key: c.name,
      number: c.number,
      caption: match ? `${c.name} · ${surnames(match.teamA)}` : c.name,
      x: c.x,
      y: c.y,
      vertical: c.vertical,
      tone,
      match,
    }
  })
}

const LEGEND: [CourtTone, MessageKey][] = [
  ['playing', 'tv.legend.playing'],
  ['called', 'tv.legend.called'],
  ['free', 'tv.legend.free'],
  ['closed', 'tv.legend.closed'],
]

/**
 * Vue TV « Où jouer ? » : le plan du club avec l'état de chaque piste en direct, les éléments
 * du club pour se repérer, la légende et les équipes appelées. Lisible à 5 m en 1080p.
 */
export function CourtMap({ view }: { view: PublicLive }) {
  const t = useT()
  const [size, setSize] = useState({ width: 0, height: 0 })
  const courts = liveCourts(view)
  const called = courts.filter((c) => c.tone === 'called' && c.match)
  return (
    <View style={styles.page}>
      <View style={styles.head}>
        <Text style={styles.title}>{t('tv.where')}</Text>
        <Text style={styles.club}>{view.tournament.clubName}</Text>
      </View>
      <View style={styles.body}>
        <View style={styles.board} onLayout={(e) => setSize(e.nativeEvent.layout)}>
          {size.width ? (
            <PlanBoard
              courts={courts}
              items={view.mapItems ?? []}
              width={size.width}
              height={size.height}
            />
          ) : null}
        </View>
        <View style={styles.side}>
          {LEGEND.map(([tone, label]) => (
            <View key={tone} style={styles.legend}>
              <View style={[styles.swatch, { backgroundColor: FILL[tone].bg }]} />
              <Text style={styles.legendText}>{t(label)}</Text>
            </View>
          ))}
          {called.length ? (
            <View style={styles.called}>
              <Text style={styles.calledKicker}>{t('tv.called')}</Text>
              {called.map((c) => (
                <View key={c.key} style={styles.calledRow}>
                  <Text style={styles.calledTeams}>
                    {[c.match?.teamA, c.match?.teamB].map((team) => surnames(team)).join('\n')}
                  </Text>
                  <Text style={styles.calledWhere}>{t('tv.goTo', { n: c.number })}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier, padding: 32, gap: 24 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 24 },
  title: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76, color: colors.encre },
  club: { fontFamily: fonts.monoBold, fontSize: 26, color: colors.grisTexte },
  body: { flex: 1, flexDirection: 'row', gap: 32 },
  board: { flex: 1, alignItems: 'flex-start' },
  side: { width: 360, gap: 14 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  swatch: { width: 56, height: 28, borderWidth: 2, borderColor: colors.encre },
  legendText: { fontFamily: fonts.monoBold, fontSize: 24, color: colors.encre },
  called: { backgroundColor: colors.encre, padding: 20, gap: 16, marginTop: 16 },
  calledKicker: { fontFamily: fonts.monoBold, fontSize: 20, color: colors.grisClair },
  calledRow: { gap: 6 },
  calledTeams: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  calledWhere: { fontFamily: fonts.monoBold, fontSize: 20, color: colors.blanc },
})
