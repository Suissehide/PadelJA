import { StyleSheet, Text, View } from 'react-native'
import { colors, fonts } from './tokens'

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
  return (
    <View style={[styles.base, styles[status]]}>
      <Text style={[styles.text, textColor[status]]}>{label || LABELS[status]}</Text>
    </View>
  )
}

const textColor = StyleSheet.create({
  direct: { color: colors.blanc },
  appele: { color: colors.blanc },
  attente: { color: colors.encre },
  retard: { color: colors.blanc },
  termine: { color: colors.grisTexte },
  forfait: { color: colors.alerte },
})

const styles = StyleSheet.create({
  base: { height: 28, paddingHorizontal: 10, justifyContent: 'center', alignSelf: 'flex-start' },
  direct: { backgroundColor: colors.piste },
  appele: { backgroundColor: colors.encre },
  attente: { borderWidth: 1.5, borderColor: colors.encre },
  retard: { backgroundColor: colors.alerte },
  termine: { paddingHorizontal: 2 },
  forfait: { borderWidth: 1.5, borderColor: colors.alerte },
  text: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7 },
})
