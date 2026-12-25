import { Button, colors, fonts, Header, Kicker, Title } from '@padelja/design-system'
import { router } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { tr } from '@/lib/i18n'

/** Lien d'un tournoi qui n'existe pas (ou plus) : on le dit, et on ramène à la liste. */
export default function MissingTournamentScreen() {
  const desktop = useDesktop()
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView>
        {desktop ? (
          <PageHeader
            kicker={tr('introuvable.erreur404LienOuvert')}
            title={tr('public.notFound')}
          />
        ) : (
          <Header style={styles.mHead}>
            <Kicker>{tr('introuvable.erreur404LienOuvert2')}</Kicker>
            <Title>{tr('introuvable.tournoiIntrouvable')}</Title>
          </Header>
        )}
        <View style={[styles.body, desktop && styles.bodyDesk]}>
          <Text style={styles.lead}>{tr('introuvable.ceLienNeMene')}</Text>
          <View style={[styles.buttons, !desktop && styles.stack]}>
            <Button
              label={tr('ja.retourTournois')}
              arrow
              onPress={() => router.replace('/tournois')}
            />
            <Button
              label={tr('introuvable.corbeille')}
              variant="contour"
              onPress={() => router.push({ pathname: '/tournois', params: { vue: 'corbeille' } })}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  mHead: { paddingHorizontal: 20, paddingTop: 16 },
  page: { flex: 1, backgroundColor: colors.papier },
  body: { padding: 20, gap: 24 },
  bodyDesk: { paddingHorizontal: 32, paddingVertical: 40, maxWidth: 760 },
  lead: { fontFamily: fonts.monoMedium, fontSize: 17, lineHeight: 26, color: colors.encre },
  buttons: { flexDirection: 'row', gap: 12 },
  stack: { flexDirection: 'column' },
})
