import { Button, colors, fonts, Title, useToastError } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'
import { useDevUser } from '@/lib/devUser'
import { tr } from '@/lib/i18n'
import { CURRENT_CLUB, PENDING_INVITATION, storage } from '@/lib/storage'

/** Lien d'invitation reçu par e-mail (/invitation?token=…) : connexion si besoin, puis on rejoint le club ou le tournoi. */
export default function InvitationScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>()
  const { data: session, isPending } = authClient.useSession()
  const [, setError] = useToastError()
  const devUser = useDevUser().active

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
      <Title>{tr('invitation.invitation')}</Title>
      {!token ? (
        <Text style={styles.text}>{tr('invitation.lienIncompletRouvreLien')}</Text>
      ) : isPending ? (
        <Text style={styles.text}>{tr('common.loading')}</Text>
      ) : session || devUser ? (
        <>
          <Text style={styles.text}>
            {tr('invitation.tuEsInviteSur', {
              email: session ? tr('invitation.connecte', { email: session.user.email }) : '',
            })}
          </Text>
          <Button label={tr('invitation.accepterInvitation')} arrow onPress={accept} />
        </>
      ) : (
        <>
          <Text style={styles.text}>{tr('invitation.connecteToiAvecAdresse')}</Text>
          <Button label={tr('ja.seConnecter')} arrow onPress={connect} />
        </>
      )}
      <Button label={tr('ja.accueil')} variant="discret" onPress={() => router.replace('/')} />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier, padding: 20, gap: 16, maxWidth: 520 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
})
