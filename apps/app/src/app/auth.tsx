import { colors, fonts } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { storeSessionFromDeepLink } from '@/lib/auth'
import { tr } from '@/lib/i18n'

/** Arrivée du lien magique dans l'app (padelja://auth?cookie=…) : on garde la session puis on rentre à l'accueil. */
export default function AuthCallback() {
  const { cookie, error } = useLocalSearchParams<{ cookie?: string; error?: string }>()

  useEffect(() => {
    if (cookie) storeSessionFromDeepLink(cookie).finally(() => router.replace('/'))
  }, [cookie])

  return (
    <View style={styles.page}>
      <Text style={styles.text}>{error ? tr('auth.lienExpireOuDeja') : tr('auth.connexion')}</Text>
      {error ? (
        <Text style={styles.link} onPress={() => router.replace('/connexion')}>
          {tr('auth.nouveauLien')}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier, padding: 20, justifyContent: 'center', gap: 16 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
  link: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
})
