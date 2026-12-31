import { colors } from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ManageRegistration } from '@/components/ManageRegistration'

/** Lien de gestion d'une inscription en ligne (PJA-53), envoyé par e-mail. */
export default function GererInscription() {
  const { token, paiement, session } = useLocalSearchParams<{
    token: string
    paiement?: string
    session?: string
  }>()
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <ManageRegistration token={token} paiement={paiement} session={session} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, maxWidth: 560, width: '100%', alignSelf: 'center' },
})
