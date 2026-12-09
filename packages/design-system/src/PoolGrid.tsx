import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Props = {
  teams: { id: string; label: string }[]
  /** Score vu par la paire de la ligne, ex. « 6-4 6-3 ». */
  result: (rowId: string, colId: string) => string | null
  standings?: Record<string, { points: number; rank: number }>
}

/** Grille de poule : résultats croisés, points et rang. */
export function PoolGrid({ teams, result, standings }: Props) {
  const c = useTheme()
  const cell = [styles.cell, { borderColor: c.encre }]
  return (
    <View style={[styles.grid, { borderColor: c.encre }]}>
      <View style={styles.row}>
        <Text style={[cell, styles.name, styles.head, { color: c.grisTexte }]}>PAIRE</Text>
        {teams.map((t, i) => (
          <Text key={t.id} style={[cell, styles.head, { color: c.grisTexte }]}>
            {i + 1}
          </Text>
        ))}
        {standings ? <Text style={[cell, styles.head, { color: c.grisTexte }]}>PTS</Text> : null}
      </View>
      {teams.map((row, i) => (
        <View key={row.id} style={styles.row}>
          <Text style={[cell, styles.name, { color: c.encre }]} numberOfLines={1}>
            {i + 1}. {row.label}
          </Text>
          {teams.map((col) => (
            <Text
              key={col.id}
              style={[
                cell,
                { color: c.encre },
                row.id === col.id && { backgroundColor: c.grisFond },
              ]}
            >
              {row.id === col.id ? '' : (result(row.id, col.id) ?? '')}
            </Text>
          ))}
          {standings ? (
            <Text style={[cell, styles.points, { color: c.encre }]}>
              {standings[row.id]?.points ?? ''}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { borderTopWidth: rules.section },
  row: { flexDirection: 'row' },
  cell: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    fontFamily: fonts.mono,
    fontSize: 12,
    textAlign: 'center',
  },
  name: { flex: 3, textAlign: 'left', fontFamily: fonts.monoMedium, textTransform: 'uppercase' },
  head: { fontFamily: fonts.monoBold, fontSize: 11 },
  points: { fontFamily: fonts.display, fontSize: 18 },
})
