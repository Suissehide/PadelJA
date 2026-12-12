import { BracketMatch, colors, fonts, rules } from '@padelja/design-system'
import type { DrawView } from '@padelja/shared'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

type DrawMatch = DrawView['matches'][number]

/** Ligne d'info d'un match de tableau (« Match 3 · à jouer », « ● En jeu »). */
function info(m: DrawMatch) {
  const slot =
    m.scheduledAt && (m.status === 'PENDING' || m.status === 'READY' || m.status === 'CALLED')
      ? new Date(m.scheduledAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : null
  return [
    m.status === 'IN_PROGRESS' ? '● En jeu' : (slot ?? `Match ${m.order + 1}`),
    slot || m.status === 'IN_PROGRESS' ? m.court : null,
    m.status === 'WALKOVER'
      ? (m.walkover ?? 'W.O.')
      : m.status === 'READY' && !slot
        ? 'à jouer'
        : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Tableau d'une épreuve en colonnes, un tour par colonne (PJ-Match-Tableau). Espace JA et page
 * publique ; `onPress` et `below` servent à la saisie du score côté JA.
 */
export function DrawBracket({
  matches,
  onPress,
  below,
}: {
  matches: DrawMatch[]
  onPress?: (m: DrawMatch) => void
  below?: (m: DrawMatch) => ReactNode
}) {
  // Tours affichés dans l'ordre, chaque bloc « tour · section »
  const groups = new Map<string, DrawMatch[]>()
  for (const m of matches) {
    const key = `${m.round}|${m.label}`
    groups.set(key, [...(groups.get(key) ?? []), m])
  }
  return (
    <ScrollView horizontal>
      <View style={styles.bracket}>
        {[...groups].map(([key, list]) => (
          <View key={key} style={styles.round}>
            <Text style={styles.roundTitle}>{key.split('|')[1]}</Text>
            <View style={styles.roundBody}>
              {list.map((m) => {
                const playable = !!m.teamAId && !!m.teamBId
                const empty = m.status === 'NOT_PLAYED' ? 'Exempt' : 'À venir'
                return (
                  <View key={m.id}>
                    <BracketMatch
                      info={info(m)}
                      a={{ team: m.teamA ?? empty, score: m.score?.map((x) => x.a).join(' ') }}
                      b={{ team: m.teamB ?? empty, score: m.score?.map((x) => x.b).join(' ') }}
                      winner={m.winnerId ? (m.winnerId === m.teamAId ? 'a' : 'b') : null}
                      onPress={playable && onPress ? () => onPress(m) : undefined}
                    />
                    {below?.(m)}
                  </View>
                )
              })}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  bracket: { flexDirection: 'row', minHeight: 640 },
  round: { width: 380, borderRightWidth: rules.ligne, borderColor: colors.encre },
  roundTitle: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.encre,
    textTransform: 'uppercase',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  roundBody: { flex: 1, justifyContent: 'space-around', padding: 28, gap: 28 },
})
