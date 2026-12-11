import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  rules,
  Status,
  Title,
} from '@padelja/design-system'
import type { ClubPayments, ClubRole, Court, Invitation, Member, MyClub } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BrandSettings } from '@/components/BrandSettings'
import { CourtMapEditor } from '@/components/CourtMapEditor'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

const ROLE_LABEL: Record<ClubRole, string> = {
  ADMIN: 'ADMIN CLUB',
  JAP: 'JAP',
  ASSISTANT: 'ADJOINT',
}

function courtDetail(c: Court) {
  return [c.indoor ? 'Indoor' : 'Extérieur', c.lighting && 'éclairée', c.isCentral && 'centrale']
    .filter(Boolean)
    .join(' · ')
}

/** Club, pistes et équipe (maquette Web 13). Un JAP de plusieurs clubs change de club d'un geste. */
export default function ClubScreen() {
  const desktop = useDesktop()
  const [clubs, setClubs] = useState<MyClub[] | null>(null)
  const [clubId, setClubId] = useState<string | null>(null)
  const [courts, setCourts] = useState<Court[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [courtName, setCourtName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ClubRole>('ASSISTANT')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [payments, setPayments] = useState<ClubPayments | null>(null)
  const [refundDays, setRefundDays] = useState('')
  const [retained, setRetained] = useState('')

  const { vue } = useLocalSearchParams<{ vue?: string }>()
  const club = clubs?.find((c) => c.id === clubId)
  const isAdmin = club?.roles.includes('ADMIN') ?? false
  const canEdit = isAdmin || (club?.roles.includes('JAP') ?? false)

  useEffect(() => {
    ;(async () => {
      const { data, error: failure } = await api.GET('/clubs')
      if (!data) return setError(errorMessage(failure))
      setClubs(data)
      const saved = await storage.get(CURRENT_CLUB)
      setClubId(data.find((c) => c.id === saved)?.id ?? data[0]?.id ?? null)
    })()
  }, [])

  const load = useCallback(async () => {
    if (!clubId || !club) return
    const params = { path: { clubId } }
    const [c, m] = await Promise.all([
      api.GET('/clubs/{clubId}/courts', { params }),
      api.GET('/clubs/{clubId}/members', { params }),
    ])
    if (club.roles.some((r) => r !== 'ASSISTANT')) {
      const p = (await api.GET('/clubs/{clubId}/payments', { params })).data ?? null
      setPayments(p)
      setRefundDays(p?.refundDeadlineDays == null ? '' : String(p.refundDeadlineDays))
      setRetained(p?.refundRetainedCents ? String(p.refundRetainedCents / 100) : '')
    }
    setCourts(c.data ?? [])
    setMembers(m.data ?? [])
    const canInvite = club.roles.some((r) => r !== 'ASSISTANT')
    setInvitations(
      canInvite ? ((await api.GET('/clubs/{clubId}/invitations', { params })).data ?? []) : [],
    )
  }, [clubId, club])

  useEffect(() => {
    load()
  }, [load])

  function choose(id: string) {
    setClubId(id)
    setError(null)
    setMessage(null)
    storage.set(CURRENT_CLUB, id)
  }

  async function addCourt() {
    if (!clubId || !courtName.trim()) return
    const { error: failure } = await api.POST('/clubs/{clubId}/courts', {
      params: { path: { clubId } },
      body: { name: courtName.trim() },
    })
    if (failure) return setError(errorMessage(failure))
    setCourtName('')
    load()
  }

  async function toggleCourt(c: Court) {
    if (!clubId) return
    await api.PATCH('/clubs/{clubId}/courts/{courtId}', {
      params: { path: { clubId, courtId: c.id } },
      body: { active: !c.active },
    })
    load()
  }

  async function invite() {
    if (!clubId) return
    setMessage(null)
    const { data, error: failure } = await api.POST('/clubs/{clubId}/invitations', {
      params: { path: { clubId } },
      body: { email: email.trim(), role },
    })
    if (!data) return setError(errorMessage(failure))
    setError(null)
    setEmail('')
    setMessage(`Invitation envoyée à ${data.email}`)
    load()
  }

  async function revoke(id: string) {
    if (!clubId) return
    await api.DELETE('/clubs/{clubId}/invitations/{invitationId}', {
      params: { path: { clubId, invitationId: id } },
    })
    load()
  }

  if (clubs && clubs.length === 0)
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.content}>
          <Title>CLUB</Title>
          <Text style={styles.text}>
            Tu n'es membre d'aucun club. Crée le tien, ou demande une invitation à son
            administrateur.
          </Text>
          <Button label="Créer un club" arrow onPress={() => router.push('/club-nouveau')} />
          <Button label="Retour" variant="discret" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    )

  const roleOptions = (
    isAdmin ? (['ASSISTANT', 'JAP', 'ADMIN'] as const) : (['ASSISTANT'] as const)
  ).map((r) => ({ value: r, label: ROLE_LABEL[r] }))

  if (vue === 'identite' && club)
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
          <Header style={desktop && deskScreen.header}>
            <Kicker style={desktop && deskScreen.kicker}>
              {club.name.toUpperCase()} · LOGO, COULEUR ET MARQUE BLANCHE
            </Kicker>
            <Title style={desktop && deskScreen.title}>IDENTITÉ</Title>
          </Header>
          <DeskBody desktop={desktop}>
            {isAdmin ? (
              <BrandSettings key={club.id} club={club} />
            ) : (
              <Meta>Seul l'administrateur du club règle son identité.</Meta>
            )}
          </DeskBody>
        </ScrollView>
      </SafeAreaView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {club
              ? `${club.name.toUpperCase()} · ${courts.length} PISTES · ${members.length} MEMBRES`
              : ' '}
          </Kicker>
          <Title style={desktop && deskScreen.title}>CLUB</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {clubs && clubs.length > 1 ? (
            <Choices
              options={clubs.map((c) => ({ value: c.id, label: c.name }))}
              value={clubId}
              onChange={choose}
            />
          ) : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
          {club && (club.address || club.city || club.openingHours) ? (
            <Meta>
              {[club.address, club.city].filter(Boolean).join(', ')}
              {club.openingHours ? `\n${club.openingHours}` : ''}
            </Meta>
          ) : null}

          {payments ? (
            <>
              <Text style={styles.section}>PAIEMENT EN LIGNE</Text>
              <Meta>
                {!payments.available
                  ? 'Paiement en ligne pas encore ouvert sur Padel JA.'
                  : payments.chargesEnabled
                    ? 'Compte Stripe actif : les inscriptions aux épreuves payantes se règlent en ligne et arrivent sur le compte du club.'
                    : payments.connected
                      ? 'Compte Stripe à compléter avant de recevoir des paiements.'
                      : 'Connecte le compte Stripe du club pour encaisser les inscriptions en ligne.'}
              </Meta>
              {isAdmin && payments.available ? (
                <>
                  {!payments.chargesEnabled ? (
                    <Button
                      label={payments.connected ? 'Compléter le compte Stripe' : 'Connecter Stripe'}
                      onPress={async () => {
                        const res = await api.POST('/clubs/{clubId}/payments/onboarding', {
                          params: { path: { clubId: clubId ?? '' } },
                        })
                        if (res.data) Linking.openURL(res.data.url)
                        else setError(errorMessage(res.error))
                      }}
                    />
                  ) : null}
                  <Meta>
                    Frais de service Padel JA :{' '}
                    {(payments.feeCents / 100).toFixed(2).replace('.', ',')} € par paire
                  </Meta>
                  <Choices
                    options={[
                      { value: 'player', label: 'Payés par le joueur' },
                      { value: 'club', label: 'Absorbés par le club' },
                    ]}
                    value={payments.feePaidByPlayer ? 'player' : 'club'}
                    onChange={async (v) => {
                      const res = await api.PUT('/clubs/{clubId}/payments/policy', {
                        params: { path: { clubId: clubId ?? '' } },
                        body: { feePaidByPlayer: v === 'player' },
                      })
                      if (res.data) setPayments(res.data)
                      else setError(errorMessage(res.error))
                    }}
                  />
                  <View style={styles.inline}>
                    <Field
                      label="Remboursé jusqu’à J- (vide = non)"
                      value={refundDays}
                      onChangeText={setRefundDays}
                      keyboardType="number-pad"
                    />
                    <Field
                      label="Retenue (€)"
                      value={retained}
                      onChangeText={setRetained}
                      keyboardType="decimal-pad"
                    />
                    <Button
                      label="Enregistrer"
                      variant="contour"
                      onPress={async () => {
                        const res = await api.PUT('/clubs/{clubId}/payments/policy', {
                          params: { path: { clubId: clubId ?? '' } },
                          body: {
                            refundDeadlineDays: refundDays.trim() ? Number(refundDays) : null,
                            refundRetainedCents: Math.round(
                              Number(retained.replace(',', '.') || 0) * 100,
                            ),
                          },
                        })
                        if (res.data) setPayments(res.data)
                        else setError(errorMessage(res.error))
                      }}
                    />
                  </View>
                </>
              ) : null}
              {payments.disputes.map((d) => (
                <Meta key={d.paymentId}>
                  ▲ Litige ouvert · {d.tournament} · {(d.amountCents / 100).toFixed(2)} € · à
                  traiter dans le tableau de bord Stripe
                </Meta>
              ))}
            </>
          ) : null}

          {canEdit && club ? (
            <>
              <Button
                label="Réseau de clubs (multi-sites)"
                variant="discret"
                onPress={() =>
                  router.push({ pathname: '/reseau/[club]', params: { club: club.id } })
                }
              />
              <Button
                label="Ligues du club"
                variant="contour"
                onPress={() =>
                  router.push({ pathname: '/ligues/[club]', params: { club: club.id } })
                }
              />
              {isAdmin ? <BrandSettings key={club.id} club={club} /> : null}
              <Button
                label="Circuits multi-clubs"
                variant="contour"
                onPress={() =>
                  router.push({ pathname: '/circuits/[club]', params: { club: club.id } })
                }
              />
              <Button
                label="Animations : americano, mexicano, montante"
                variant="contour"
                onPress={() =>
                  router.push({ pathname: '/animations/[club]', params: { club: club.id } })
                }
              />
              <Button
                label="Espace club : calendrier et statistiques"
                onPress={() =>
                  router.push({ pathname: '/espace-club/[id]', params: { id: club.id } })
                }
              />
            </>
          ) : null}
          {canEdit && club ? (
            <Button
              label="Écrans TV du club (Club Pro)"
              variant="contour"
              onPress={() => router.push({ pathname: '/ecrans/[id]', params: { id: club.id } })}
            />
          ) : null}
          <Text style={styles.section}>PISTES</Text>
          {courts.map((c) => (
            <ListRow key={c.id}>
              <Text style={styles.courtNumber}>P{c.position + 1}</Text>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{c.name}</Text>
                <Meta>{courtDetail(c)}</Meta>
              </View>
              {canEdit ? (
                <Button
                  label={c.active ? 'Disponible' : 'Indisponible'}
                  variant={c.active ? 'contour' : 'discret'}
                  onPress={() => toggleCourt(c)}
                />
              ) : (
                <Status
                  status={c.active ? 'attente' : 'retard'}
                  label={c.active ? 'DISPONIBLE' : 'INDISPONIBLE'}
                />
              )}
            </ListRow>
          ))}
          {canEdit ? (
            <View style={styles.inline}>
              <View style={styles.grow}>
                <Field label="Nouvelle piste" value={courtName} onChangeText={setCourtName} />
              </View>
              <Button label="Ajouter" variant="noir" onPress={addCourt} />
            </View>
          ) : null}
          {canEdit && club && courts.length ? (
            <>
              <Text style={styles.section}>PLAN DU CLUB (MODE TV)</Text>
              <CourtMapEditor clubId={club.id} courts={courts} onChange={load} />
            </>
          ) : null}

          <Text style={styles.section}>ÉQUIPE ET RÔLES</Text>
          {members.map((m) => (
            <ListRow key={`${m.userId}-${m.role}`}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{m.name || m.email}</Text>
                <Meta>{m.email}</Meta>
              </View>
              <Status status="appele" label={ROLE_LABEL[m.role]} />
            </ListRow>
          ))}
          {invitations.map((i) => (
            <ListRow key={i.id}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{i.email}</Text>
                <Meta>
                  Invité comme {ROLE_LABEL[i.role].toLowerCase()} · expire le{' '}
                  {new Date(i.expiresAt).toLocaleDateString('fr-FR')}
                </Meta>
              </View>
              <Status status="forfait" label="INVITATION ENVOYÉE" />
              <Button label="Révoquer" variant="discret" onPress={() => revoke(i.id)} />
            </ListRow>
          ))}

          {canEdit ? (
            <>
              <Text style={styles.section}>INVITER</Text>
              <Field
                label="E-mail"
                value={email}
                onChangeText={setEmail}
                placeholder="adjoint@club.fr"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <Choices options={roleOptions} value={role} onChange={setRole} />
              <Button label={`Inviter ${ROLE_LABEL[role].toLowerCase()}`} onPress={invite} />
              {message ? <Text style={styles.text}>{message}</Text> : null}
              <Meta>
                Un adjoint saisit les scores et appelle les matchs. Il ne modifie ni les pistes, ni
                les tableaux, ni les inscriptions.
              </Meta>
            </>
          ) : null}

          <Button
            label="Créer un autre club"
            variant="discret"
            onPress={() => router.push('/club-nouveau')}
          />
          <Button label="Retour" variant="discret" onPress={() => router.replace('/')} />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
    marginTop: 16,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  courtNumber: { fontFamily: fonts.display, fontSize: 40, color: colors.piste, width: 64 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre },
})
