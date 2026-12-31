import {
  Button,
  Checkbox,
  Choices,
  colors,
  fonts,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import { DPA_VERSION, type InvitationPreview } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'
import { useDevUser } from '@/lib/devUser'
import { tr } from '@/lib/i18n'
import { chooseClub, PENDING_INVITATION, storage } from '@/lib/storage'

/** Choix « nouveau club » dans la reprise d'un club provisoire. */
const NEW_CLUB = 'nouveau'

/**
 * Lien d'invitation reçu par e-mail (/invitation?token=…) : connexion si besoin, puis on rejoint le club ou le
 * tournoi. Pour un club provisoire (PJA-134), l'invité reprend le club à son nom ou le verse dans le sien.
 */
export default function InvitationScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>()
  const { data: session, isPending } = authClient.useSession()
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
  const devUser = useDevUser().active
  const connected = !!session || !!devUser
  const [preview, setPreview] = useState<InvitationPreview | null>(null)
  const [target, setTarget] = useState(NEW_CLUB)
  const [dpa, setDpa] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token || !connected) return
    api.POST('/invitations/preview', { body: { token } }).then(({ data, error }) => {
      if (!data) return setError(errorMessage(error))
      setPreview(data)
      // Il a déjà son club : on propose de ranger les tournois dedans plutôt que d'en créer un second
      setTarget(data.clubs[0]?.id ?? NEW_CLUB)
    })
  }, [token, connected])

  async function connect() {
    if (token) await storage.set(PENDING_INVITATION, token)
    router.push('/connexion')
  }

  async function accept() {
    if (!token) return
    const handover = preview?.handover
    if (handover && !dpa) return setError(tr('clubNouveau.accepteContratSousTraitance'))
    setBusy(true)
    const { data, error: failure } = await api.POST('/invitations/accept', {
      body: {
        token,
        ...(handover && {
          handover: { dpaAccepted: true, clubId: target === NEW_CLUB ? null : target },
        }),
      },
    })
    setBusy(false)
    if (!data) return setError(errorMessage(failure))
    if (handover) setMessage(tr('sansClub.repris'))
    await storage.remove(PENDING_INVITATION)
    await chooseClub(data.id)
    router.replace('/club')
  }

  if (preview?.handover)
    return (
      <View style={styles.page}>
        <Title>{tr('sansClub.reprendreTitre', { name: preview.clubName.toUpperCase() })}</Title>
        <Text style={styles.text}>
          {preview.tournaments
            ? tr.n('sansClub.reprendreTexte', preview.tournaments, { name: preview.clubName })
            : tr('sansClub.reprendreVide', { name: preview.clubName })}
        </Text>
        {preview.clubs.length ? (
          <>
            <Text style={styles.label}>{tr('sansClub.ouRanger')}</Text>
            <Choices
              size="petit"
              options={[
                ...preview.clubs.map((c) => ({ value: c.id, label: c.name })),
                {
                  value: NEW_CLUB,
                  label: tr('sansClub.nouveauClub'),
                },
              ]}
              value={target}
              onChange={setTarget}
            />
          </>
        ) : null}
        <Text style={styles.text}>
          {target === NEW_CLUB ? tr('sansClub.japReste') : tr('sansClub.japTournois')}
        </Text>
        <Checkbox checked={dpa} onChange={setDpa}>
          <Text style={styles.terms}>
            {tr('clubNouveau.accepteNomClubContrat', { version: DPA_VERSION })}
          </Text>
        </Checkbox>
        <Button label={tr('sansClub.reprendre')} arrow disabled={busy} onPress={accept} />
        <Button label={tr('ja.accueil')} variant="discret" onPress={() => router.replace('/')} />
      </View>
    )

  return (
    <View style={styles.page}>
      <Title>{tr('invitation.invitation')}</Title>
      {!token ? (
        <Text style={styles.text}>{tr('invitation.lienIncompletRouvreLien')}</Text>
      ) : isPending ? (
        <Text style={styles.text}>{tr('common.loading')}</Text>
      ) : connected ? (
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
  page: { flex: 1, backgroundColor: colors.papier, padding: 20, gap: 16, maxWidth: 560 },
  label: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  terms: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.encre },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
})
