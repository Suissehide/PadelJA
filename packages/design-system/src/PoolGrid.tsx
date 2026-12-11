import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Props = {
  title: string
  /** Ex. « P100 M · 2 qualifiés ». */
  info?: string
  teams: { id: string; label: string }[]
  /** Score vu par la paire de la ligne, ex. « 6-4 ». */
  result: (rowId: string, colId: string) => string | null
}

const won = (v: string) => {
  const [a, b] = v.split(/[-\s]/).map(Number)
  return (a ?? 0) > (b ?? 0)
}

/** Grille de poule PJ-Grille-Poule : résultats croisés, diagonale noire, victoires en bleu. */
export function PoolGrid({ title, info, teams, result }: Props) {
  const c = useTheme()
  return (
    <View style={[styles.grid, { borderColor: c.encre, backgroundColor: c.blanc }]}>
      <View style={[styles.head, { borderColor: c.encre }]}>
        <Text style={[styles.title, { color: c.encre }]}>{title}</Text>
        {info ? <Text style={[styles.info, { color: c.grisTexte }]}>{info}</Text> : null}
      </View>
      {teams.map((row) => (
        <View key={row.id} style={[styles.row, { borderColor: c.encre }]}>
          <Text style={[styles.name, { color: c.encre }]} numberOfLines={1}>
            {row.label}
          </Text>
          {teams.map((col) => {
            if (row.id === col.id)
              return (
                <View
                  key={col.id}
                  style={[styles.cell, { borderColor: c.encre, backgroundColor: c.encre }]}
                />
              )
            const v = result(row.id, col.id) ?? ''
            return (
              <Text
                key={col.id}
                style={[
                  styles.cell,
                  styles.score,
                  { borderColor: c.encre, color: v && won(v) ? c.pisteHover : c.grisTexte },
                ]}
              >
                {v}
              </Text>
            )
          })}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { borderWidth: rules.ligne },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: rules.section,
  },
  title: { fontFamily: fonts.display, fontSize: 26, textTransform: 'uppercase' },
  info: { fontFamily: fonts.monoBold, fontSize: 11, textTransform: 'uppercase' },
  row: { flexDirection: 'row', borderBottomWidth: rules.ligne },
  name: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontFamily: fonts.display,
    fontSize: 17,
    textTransform: 'uppercase',
  },
  cell: { width: 56, borderLeftWidth: rules.ligne },
  score: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingTop: 12,
  },
})
