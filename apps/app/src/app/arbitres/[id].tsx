import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { RefereesView } from '@padelja/shared'
import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

/**
 * Arbitres du tournoi (id = tournoi) : le JAP principal invite un adjoint par e-mail et le retire en un geste.
 * L'adjoint lance les matchs et saisit les scores, sans réglages ni inscriptions.
 */
export default function ArbitresScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [view, setView] = useState<RefereesView>({ referees: [], invitations: [] })
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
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
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {view.referees.length} ARBITRE{view.referees.length > 1 ? 'S' : ''} ·{' '}
            {view.invitations.length} INVITATION{view.invitations.length > 1 ? 'S' : ''} EN ATTENTE
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Arbitres</Text>
        </View>
        <DeskBody desktop={desktop}>
          {view.referees.map((r) => (
            <View key={r.userId} style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.label}>{r.name}</Text>
                <Text style={styles.meta}>
                  {r.role === 'JAP' ? 'Juge-arbitre principal' : 'Adjoint : lancements et scores'} ·{' '}
                  {r.email}
                </Text>
              </View>
              {r.role === 'ASSISTANT' ? (
                <Button
                  label="Retirer"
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
                <Text style={styles.meta}>Invitation envoyée, en attente</Text>
              </View>
              <Button
                label="Annuler"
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
            label="E-mail de l'adjoint"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            label="Inviter un adjoint"
            arrow
            onPress={invite}
            disabled={!email.includes('@')}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.meta}>
            L'adjoint reçoit un lien par e-mail et se connecte avec cette adresse. Le journal du
            tournoi trace chaque lancement et chaque score.
          </Text>
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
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
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
