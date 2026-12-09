import { StyleSheet, Text, View } from 'react-native'
import { type MatchStatus, Status } from './Status'
import { useTheme } from './theme'
import { fonts, rules, touch } from './tokens'

type Props = {
  time?: string
  court?: string
  teamA: string
  teamB: string
  event?: string
  score?: string
  status?: MatchStatus
  statusLabel?: string
}

/** Ligne de match PJ-Ligne-Match : heure, piste, paires, épreuve, score ; filet bleu à gauche quand le match est en jeu. */
export function MatchLine({
  time,
  court,
  teamA,
  teamB,
  event,
  score,
  status = 'attente',
  statusLabel,
}: Props) {
  const c = useTheme()
  const live = status === 'direct'
  return (
    <View
      style={[
        styles.row,
        { borderColor: c.encre },
        live && { borderLeftWidth: 6, borderLeftColor: c.piste, paddingLeft: 10 },
      ]}
    >
      {time || court ? (
        <View style={styles.when}>
          {time ? <Text style={[styles.time, { color: c.encre }]}>{time}</Text> : null}
          {court ? <Text style={[styles.meta, { color: c.grisTexte }]}>{court}</Text> : null}
        </View>
      ) : null}
      <View style={styles.grow}>
        <Text style={[styles.teams, { color: c.encre }]} numberOfLines={2}>
          {teamA} × {teamB}
        </Text>
        {event ? <Text style={[styles.meta, { color: c.grisTexte }]}>{event}</Text> : null}
      </View>
      {score ? (
        <Text style={[styles.score, { color: live ? c.piste : c.encre }]}>{score}</Text>
      ) : null}
      <Status status={status} label={statusLabel} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: touch + 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    paddingVertical: 8,
  },
  when: { width: 64 },
  time: { fontFamily: fonts.display, fontSize: 24 },
  grow: { flex: 1, gap: 2 },
  teams: { fontFamily: fonts.monoMedium, fontSize: 14, textTransform: 'uppercase' },
  meta: { fontFamily: fonts.mono, fontSize: 12 },
  score: { fontFamily: fonts.display, fontSize: 22 },
})
