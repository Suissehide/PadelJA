import { Button, colors, ErrorText, fonts, Title } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'
import { CURRENT_CLUB, PENDING_INVITATION, storage } from '@/lib/storage'

/** Lien d'invitation reçu par e-mail (/invitation?token=…) : connexion si besoin, puis on rejoint le club ou le tournoi. */
export default function InvitationScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>()
  const { data: session, isPending } = authClient.useSession()
  const [error, setError] = useState<string | null>(null)
  const devUser = Boolean(process.env.EXPO_PUBLIC_DEV_USER_ID)

  async function connect() {
    if (token) await storage.set(PENDING_INVITATION, token)
    router.push('/connexion')
  }

  async function accept() {
    if (!token) return
    const { data, error: failure } = await api.POST('/invitations/accept', { body: { token } })
    if (!data) return setError(errorMessage(failure))
    await storage.remove(PENDING_INVITATION)
    await storage.set(CURRENT_CLUB, data.id)
    router.replace('/club')
  }

  return (
    <View style={styles.page}>
      <Title>INVITATION</Title>
      {!token ? (
        <Text style={styles.text}>Lien incomplet : rouvre le lien reçu par e-mail.</Text>
      ) : isPending ? (
        <Text style={styles.text}>Chargement…</Text>
      ) : session || devUser ? (
        <>
          <Text style={styles.text}>
            Tu es invité sur Padel JA (club ou arbitrage d’un tournoi)
            {session ? ` (connecté : ${session.user.email})` : ''}.
          </Text>
          <Button label="Accepter l’invitation" arrow onPress={accept} />
        </>
      ) : (
        <>
          <Text style={styles.text}>
            Connecte-toi avec l'adresse e-mail qui a reçu l'invitation, puis reviens ici.
          </Text>
          <Button label="Se connecter" arrow onPress={connect} />
        </>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label="Accueil" variant="discret" onPress={() => router.replace('/')} />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier, padding: 20, gap: 16, maxWidth: 520 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
})
