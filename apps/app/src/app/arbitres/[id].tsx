import {
  Button,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
  useToastError,
} from '@padelja/design-system'
import type { RefereesView } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

/**
 * Arbitres du tournoi (id = tournoi) : le JAP principal invite un adjoint par e-mail et le retire en un geste.
 * L'adjoint lance les matchs et saisit les scores, sans réglages ni inscriptions.
 */
export default function ArbitresScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<RefereesView>({ referees: [], invitations: [] })
  const [email, setEmail] = useState('')
  const [, setError] = useToastError()
  const path = { params: { path: { tournamentId: id } } }

  const load = useCallback(async () => {
    const res = await api.GET('/tournaments/{tournamentId}/referees', {
      params: { path: { tournamentId: id } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setView(res.data)
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  async function done(res: { data?: RefereesView; error?: unknown }) {
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setView(res.data)
  }

  async function invite() {
    await done(await api.POST('/tournaments/{tournamentId}/referees', { ...path, body: { email } }))
    setEmail('')
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {`${tr.n('arbitres.arbitre', view.referees.length)} · ${tr.n('arbitres.invitationAttente', view.invitations.length)}`}
          </Kicker>
          <Title style={desktop && deskScreen.title}>{tr('arbitres.arbitres')}</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {view.referees.map((r) => (
            <View key={r.userId} style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.label}>{r.name}</Text>
                <Meta>
                  {r.role === 'JAP'
                    ? tr('arbitres.jugeArbitrePrincipal')
                    : tr('arbitres.adjointLancementsScores')}{' '}
                  · {r.email}
                </Meta>
              </View>
              {r.role === 'ASSISTANT' ? (
                <Button
                  label={tr('ja.retirer')}
                  variant="contour"
                  onPress={async () =>
                    done(
                      await api.DELETE('/tournaments/{tournamentId}/referees/{userId}', {
                        params: { path: { tournamentId: id, userId: r.userId } },
                      }),
                    )
                  }
                />
              ) : null}
            </View>
          ))}
          {view.invitations.map((i) => (
            <View key={i.id} style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.label}>{i.email}</Text>
                <Meta>{tr('arbitres.invitationEnvoyeeAttente')}</Meta>
              </View>
              <Button
                label={tr('common.cancel')}
                variant="contour"
                onPress={async () =>
                  done(
                    await api.DELETE(
                      '/tournaments/{tournamentId}/referees/invitations/{invitationId}',
                      { params: { path: { tournamentId: id, invitationId: i.id } } },
                    ),
                  )
                }
              />
            </View>
          ))}
          <Field
            label={tr('arbitres.eMailAdjoint')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            label={tr('arbitres.inviterAdjoint')}
            arrow
            onPress={invite}
            disabled={!email.includes('@')}
          />
          <Meta>{tr('arbitres.adjointRecoitLienPar')}</Meta>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  grow: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
    paddingVertical: 8,
  },
  label: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
})
