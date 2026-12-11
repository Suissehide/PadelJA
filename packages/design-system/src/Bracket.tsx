import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts, rules } from './tokens'

type Side = { seed?: string | number | null; team?: string | null; score?: string }

/** Match de tableau PJ-Match-Tableau : en-tête (tour, piste, heure), deux paires, le vainqueur marqué d'un filet bleu. */
export function BracketMatch({
  info,
  a,
  b,
  winner,
  onPress,
}: {
  info: string
  a: Side
  b: Side
  winner?: 'a' | 'b' | null
  onPress?: () => void
}) {
  const c = useTheme()
  const line = (s: Side, win: boolean) => (
    <View
      style={[styles.side, win && { borderLeftWidth: 4, borderLeftColor: c.piste, paddingLeft: 6 }]}
    >
      <Text style={[styles.seed, { color: c.grisTexte }]}>{s.seed ?? ''}</Text>
      <Text
        style={[styles.team, { color: win || !winner ? c.encre : c.grisTexte }]}
        numberOfLines={1}
      >
        {s.team ?? '—'}
      </Text>
      <Text style={[styles.score, { color: win || !winner ? c.encre : c.grisTexte }]}>
        {s.score ?? ''}
      </Text>
    </View>
  )
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.match, { borderColor: c.encre, backgroundColor: c.blanc }]}
    >
      <Text style={[styles.info, { color: c.grisTexte, borderColor: c.encre }]}>
        {info.toUpperCase()}
      </Text>
      {line(a, winner === 'a')}
      <View style={[styles.sep, { backgroundColor: c.encre }]} />
      {line(b, winner === 'b')}
    </Pressable>
  )
}

/** Clavier de score PJ-Clavier-Score : jeux 0 à 7, Annuler et Set suivant. */
export function ScorePad({
  target,
  set,
  onDigit,
  onCancel,
  onNext,
  nextLabel = 'Set suivant',
}: {
  target: string
  set: number
  onDigit: (n: number) => void
  onCancel: () => void
  onNext: () => void
  nextLabel?: string
}) {
  const c = useTheme()
  return (
    <View>
      <View style={styles.padHead}>
        <Text style={[styles.padLabel, { color: c.grisTexte }]}>{target.toUpperCase()}</Text>
        <Text style={[styles.padLabel, { color: c.grisTexte }]}>SET {set}</Text>
      </View>
      <View style={styles.keys}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={String(n)}
            onPress={() => onDigit(n)}
            style={(state) => {
              const hovered = (state as { hovered?: boolean }).hovered || state.pressed
              return [
                styles.key,
                { borderColor: c.encre, backgroundColor: hovered ? c.encre : c.blanc },
              ]
            }}
          >
            {(state) => (
              <Text
                style={[
                  styles.keyText,
                  {
                    color:
                      (state as { hovered?: boolean }).hovered || state.pressed ? c.blanc : c.encre,
                  },
                ]}
              >
                {n}
              </Text>
            )}
          </Pressable>
        ))}
      </View>
      <View style={styles.padFoot}>
        <Pressable
          onPress={onCancel}
          style={[styles.cancel, { borderColor: c.encre }]}
          accessibilityRole="button"
        >
          <Text style={[styles.cancelText, { color: c.encre }]}>ANNULER</Text>
        </Pressable>
        <Pressable
          onPress={onNext}
          style={[styles.next, { backgroundColor: c.encre }]}
          accessibilityRole="button"
        >
          <Text style={[styles.nextText, { color: c.papier }]}>{nextLabel.toUpperCase()} →</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  match: { borderWidth: rules.ligne },
  info: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: rules.ligne,
    fontFamily: fonts.monoBold,
    fontSize: 11,
  },
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  seed: { width: 20, fontFamily: fonts.monoBold, fontSize: 11 },
  team: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.display,
    fontSize: 18,
    textTransform: 'uppercase',
  },
  score: { fontFamily: fonts.monoBold, fontSize: 14 },
  sep: { height: rules.ligne },
  padHead: { flexDirection: 'row', justifyContent: 'space-between', padding: 10 },
  padLabel: { fontFamily: fonts.monoBold, fontSize: 12 },
  keys: { flexDirection: 'row', flexWrap: 'wrap' },
  key: {
    width: '25%',
    height: 64,
    borderWidth: rules.ligne,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontFamily: fonts.display, fontSize: 40 },
  padFoot: { flexDirection: 'row' },
  cancel: {
    flex: 1,
    height: 56,
    borderWidth: rules.ligne,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontFamily: fonts.monoBold, fontSize: 13 },
  next: { flex: 2, height: 56, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontFamily: fonts.display, fontSize: 20 },
})
