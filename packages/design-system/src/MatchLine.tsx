import { StyleSheet, Text, View } from 'react-native'
import { type MatchStatus, Status } from './Status'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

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

/**
 * Ligne de match PJ-Ligne-Match (bureau) : heure et piste en Anton 48, paires, épreuve, score, statut.
 * En jeu, toute la ligne passe en bleu piste, texte blanc.
 */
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
  const ink = live ? c.blanc : c.encre
  return (
    <View style={[styles.row, { borderColor: c.encre }, live && { backgroundColor: c.piste }]}>
      <Text style={[styles.big, styles.time, { color: ink }]}>{time ?? ''}</Text>
      <Text
        style={[
          styles.big,
          styles.court,
          (court?.length ?? 0) > 3 && styles.courtLong,
          { color: live ? c.blanc : c.piste },
        ]}
        numberOfLines={1}
      >
        {court ?? ''}
      </Text>
      <View style={styles.grow}>
        <Text style={[styles.teams, { color: ink }]} numberOfLines={1}>
          {teamA} × {teamB}
        </Text>
        {event ? (
          <Text style={[styles.meta, { color: live ? c.blanc : c.grisTexte }]}>{event}</Text>
        ) : null}
      </View>
      <Text style={[styles.score, { color: ink }]}>{score ?? ''}</Text>
      <View style={styles.status}>
        <Status status={status} label={statusLabel} />
      </View>
    </View>
  )
}

/** Match en carte mobile PJ-Match-Mobile : heure et piste à gauche, épreuve, paires sur deux lignes, statut. */
export function MatchCard({
  time,
  court,
  teamA,
  teamB,
  event,
  status = 'attente',
  statusLabel,
}: Props) {
  const c = useTheme()
  return (
    <View style={[styles.card, { borderColor: c.encre }]}>
      <View style={styles.cardWhen}>
        <Text style={[styles.cardTime, { color: c.encre }]}>{time ?? ''}</Text>
        {court ? <Text style={[styles.cardCourt, { color: c.piste }]}>{court}</Text> : null}
      </View>
      <View style={styles.cardBody}>
        {event ? <Text style={[styles.cardEvent, { color: c.grisTexte }]}>{event}</Text> : null}
        <Text style={[styles.cardTeams, { color: c.encre }]}>
          {teamA}
          {'\n'}× {teamB}
        </Text>
        <Status status={status} label={statusLabel} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 32,
    borderBottomWidth: rules.ligne,
  },
  big: { fontFamily: fonts.display, fontSize: 48, lineHeight: 53 },
  time: { width: 120 },
  court: { width: 90 },
  courtLong: { fontSize: 20, lineHeight: 24 },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  teams: { fontFamily: fonts.display, fontSize: 26, lineHeight: 34, textTransform: 'uppercase' },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, textTransform: 'uppercase' },
  score: { fontFamily: fonts.display, fontSize: 32, letterSpacing: 1.2, minWidth: 120 },
  status: { width: 140 },
  card: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderTopWidth: rules.ligne,
  },
  cardWhen: { width: 76, gap: 4 },
  cardTime: { fontFamily: fonts.display, fontSize: 30, lineHeight: 33 },
  cardCourt: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22 },
  cardBody: { flex: 1, minWidth: 0, gap: 6 },
  cardEvent: { fontFamily: fonts.monoMedium, fontSize: 11, textTransform: 'uppercase' },
  cardTeams: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 25,
    textTransform: 'uppercase',
  },
})
