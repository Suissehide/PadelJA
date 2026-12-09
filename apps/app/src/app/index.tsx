import { Button, colors, fonts, rules, Status } from '@padelja/design-system'
import { CATEGORIES } from '@padelja/fft-rules'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/** Accueil commun iOS, Android et web. Les vrais écrans arrivent avec les tickets suivants. */
export default function Home() {
  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.kicker}>JUGE-ARBITRE · PADEL</Text>
        <Text style={styles.title}>PADEL JA</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.text}>
          De l'import MOJA au classement final. Catégories : {CATEGORIES.join(' · ')}.
        </Text>
        <Status status="direct" />
        <Button label="Entrer un code tournoi" arrow />
        <Button label="Je suis juge-arbitre" variant="contour" />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier, padding: 20 },
  header: { borderBottomWidth: rules.section, borderColor: colors.encre, paddingBottom: 12 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
  body: { gap: 16, paddingTop: 24, maxWidth: 480 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre, lineHeight: 22 },
})
