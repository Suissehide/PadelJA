import { colors, fonts, Header, Kicker, Title } from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubMapEditor } from '@/components/ClubMapEditor'
import { useDesktop } from '@/components/WebShell'
import { api } from '@/lib/api'

/** Plan du club (maquette Web - Plan du club) : pistes et éléments du club sur une grille 12 × 8. */
export default function PlanScreen() {
  const desktop = useDesktop()
  const [club, setClub] = useState<MyClub | null>(null)
  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClub(data?.[0] ?? null))
  }, [])
  return (
    <SafeAreaView style={styles.page}>
      {desktop ? (
        <View style={styles.crumbs}>
          <Pressable accessibilityRole="link" onPress={() => router.push('/club')}>
            <Text style={styles.crumb}>Club</Text>
          </Pressable>
          <Text style={styles.crumbSep}>›</Text>
          <Text style={styles.crumbHere}>PLAN DU CLUB</Text>
          {club ? <Text style={styles.crumbClub}>· {club.name}</Text> : null}
        </View>
      ) : (
        <Header style={styles.mHead}>
          <Kicker>{club?.name.toUpperCase() ?? 'CLUB'}</Kicker>
          <Title>PLAN DU CLUB</Title>
        </Header>
      )}
      {club ? <ClubMapEditor clubId={club.id} clubName={club.name} desktop={desktop} /> : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  mHead: { paddingHorizontal: 20, paddingTop: 16 },
  crumbs: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    backgroundColor: colors.blanc,
    borderBottomWidth: 2,
    borderColor: colors.encre,
  },
  crumb: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.grisTexte },
  crumbSep: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.grisTexte },
  crumbHere: { fontFamily: fonts.display, fontSize: 30, color: colors.encre },
  crumbClub: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.grisTexte },
})
