import { colors, fonts, Header, Kicker, Title } from '@padelja/design-system'
import type { MyClub } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubMapEditor } from '@/components/ClubMapEditor'
import { BackLink, useDesktop } from '@/components/WebShell'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'
import { CURRENT_CLUB, storage } from '@/lib/storage'

/** Plan du club (maquette Web - Plan du club) : pistes et éléments du club sur une grille 12 × 8. */
export default function PlanScreen() {
  const desktop = useDesktop()
  const [club, setClub] = useState<MyClub | null>(null)
  useEffect(() => {
    // Le club choisi sur la page Club, comme là-bas : sinon le premier de la liste
    Promise.all([api.GET('/clubs'), storage.get(CURRENT_CLUB)]).then(([{ data }, saved]) =>
      setClub(data?.find((c) => c.id === saved) ?? data?.[0] ?? null),
    )
  }, [])
  const toClub = () => router.push('/club')
  return (
    <SafeAreaView style={styles.page}>
      {desktop ? (
        <View style={styles.crumbs}>
          <BackLink label={tr('profile.club')} onPress={toClub} />
          <Text style={styles.crumbHere}>{tr('plan.planClub')}</Text>
          {club ? <Text style={styles.crumbClub}>· {club.name}</Text> : null}
        </View>
      ) : (
        <Header style={styles.mHead}>
          <View style={styles.mBack}>
            <BackLink label={tr('profile.club')} onPress={toClub} />
          </View>
          <Kicker>{club?.name.toUpperCase() ?? 'CLUB'}</Kicker>
          <Title>{tr('plan.planClub')}</Title>
        </Header>
      )}
      {club ? <ClubMapEditor clubId={club.id} clubName={club.name} desktop={desktop} /> : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  mHead: { paddingHorizontal: 20, paddingTop: 16 },
  mBack: { alignSelf: 'flex-start', marginBottom: 12 },
  crumbs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 16,
    backgroundColor: colors.blanc,
    borderBottomWidth: 2,
    borderColor: colors.encre,
  },
  crumbHere: { fontFamily: fonts.display, fontSize: 30, lineHeight: 30, color: colors.encre },
  crumbClub: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.grisTexte },
})
