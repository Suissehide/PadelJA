import { Button, colors, fonts, OffCourt } from '@padelja/design-system'
import { router, Stack, usePathname } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useDesktop } from '@/components/WebShell'
import { useT } from '@/lib/i18n'

/** Adresse qui ne correspond à aucun écran : on le dit, on montre l'adresse, on ramène à l'accueil. */
export default function NotFoundScreen() {
  const tr = useT()
  const desktop = useDesktop()
  const path = usePathname()
  return (
    <SafeAreaView style={styles.page}>
      <Stack.Screen options={{ title: tr('notFound.title') }} />
      <ScrollView contentContainerStyle={[styles.body, desktop && styles.bodyDesk]}>
        <View style={[styles.text, desktop && styles.textDesk]}>
          <Text style={[styles.code, desktop && styles.codeDesk]}>404</Text>
          <Text style={styles.kicker} numberOfLines={2}>
            {tr('notFound.kicker', { path }).toUpperCase()}
          </Text>
          <Text style={[styles.title, desktop && styles.titleDesk]} accessibilityRole="header">
            {tr('notFound.title').toUpperCase()}
          </Text>
          <Text style={styles.lead}>{tr('notFound.text')}</Text>
          <View style={[styles.buttons, !desktop && styles.stack]}>
            <Button label={tr('notFound.home')} arrow onPress={() => router.replace('/')} />
            {router.canGoBack() ? (
              <Button label={tr('notFound.back')} variant="contour" onPress={() => router.back()} />
            ) : null}
          </View>
        </View>
        <OffCourt width={desktop ? 480 : 300} label={tr('notFound.image')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  body: { flexGrow: 1, padding: 20, paddingTop: 28, gap: 40 },
  bodyDesk: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 80,
    padding: 56,
  },
  text: { gap: 18 },
  textDesk: { flexShrink: 1, maxWidth: 640, gap: 24 },
  code: { fontFamily: fonts.display, fontSize: 120, lineHeight: 128, color: colors.piste },
  codeDesk: { fontSize: 200, lineHeight: 208 },
  kicker: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 60, color: colors.encre },
  titleDesk: { fontSize: 88, lineHeight: 100 },
  lead: { fontFamily: fonts.monoMedium, fontSize: 17, lineHeight: 26, color: colors.encre },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 8 },
  stack: { flexDirection: 'column' },
})
