import { colors } from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PayShare } from '@/components/PayShare'

/** Lien de paiement d'un joueur, reçu par e-mail. */
export default function PayerPart() {
  const { token, paiement, session } = useLocalSearchParams<{
    token: string
    paiement?: string
    session?: string
  }>()
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <PayShare token={token} paiement={paiement} session={session} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, maxWidth: 560, width: '100%', alignSelf: 'center' },
})
