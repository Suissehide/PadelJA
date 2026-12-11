import { StyleSheet, Text, View } from 'react-native'
import { useTheme } from './theme'
import { fonts } from './tokens'

export type MatchStatus = 'direct' | 'appele' | 'attente' | 'retard' | 'termine' | 'forfait'

const LABELS: Record<MatchStatus, string> = {
  direct: '● EN JEU',
  appele: 'APPELÉ',
  attente: "À L'HEURE",
  retard: 'RETARD',
  termine: 'TERMINÉ',
  forfait: 'FORFAIT',
}

/** Étiquette de statut PJ-Statut. Bleu = direct, orange = retard ou forfait, le reste à l'encre. */
export function Status({ status, label }: { status: MatchStatus; label?: string }) {
  const c = useTheme()
  const look: Record<MatchStatus, [object, string]> = {
    direct: [{ backgroundColor: c.piste, borderWidth: 1.5, borderColor: c.blanc }, c.blanc],
    appele: [{ backgroundColor: c.encre }, c.papier],
    attente: [{ borderWidth: 1.5, borderColor: c.encre }, c.encre],
    retard: [{ backgroundColor: c.alerte }, c.blanc],
    termine: [{ paddingHorizontal: 2 }, c.grisTexte],
    forfait: [{ borderWidth: 1.5, borderColor: c.alerte }, c.alerte],
  }
  const [box, color] = look[status]
  return (
    <View style={[styles.base, box]}>
      <Text style={[styles.text, { color }]}>{label || LABELS[status]}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  base: { height: 28, paddingHorizontal: 10, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
})
