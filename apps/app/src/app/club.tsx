import {
  Button,
  Choices,
  colors,
  Field,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  rules,
  Status,
  Switch,
  Title,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { ClubPayments, Court, MyClub } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { BrandSettings } from '@/components/BrandSettings'
import { useClubTeam } from '@/components/ClubTeam'
import { DeskButton, desk, Tag } from '@/components/Desk'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { CURRENT_CLUB, storage } from '@/lib/storage'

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
  const [courtName, setCourtName] = useState('')
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
  const [payments, setPayments] = useState<ClubPayments | null>(null)
  const [refundDays, setRefundDays] = useState('')
  const [retained, setRetained] = useState('')

  const { vue } = useLocalSearchParams<{ vue?: string }>()
  const club = clubs?.find((c) => c.id === clubId)
  const isAdmin = club?.roles.includes('ADMIN') ?? false
  const canEdit = isAdmin || (club?.roles.includes('JAP') ?? false)

  const loadClubs = useCallback(async () => {
    const { data, error: failure } = await api.GET('/clubs')
    if (!data) return setError(errorMessage(failure))
    setClubs(data)
    const saved = await storage.get(CURRENT_CLUB)
    setClubId(data.find((c) => c.id === saved)?.id ?? data[0]?.id ?? null)
  }, [])

  useEffect(() => {
    loadClubs()
  }, [loadClubs])

  // Mes rôles changent quand je lâche un rôle ou quitte le club : la liste des clubs est rechargée
  const team = useClubTeam({ club, desktop, onMineChanged: loadClubs })

  const load = useCallback(async () => {
    if (!clubId || !club) return
    const params = { path: { clubId } }
    const c = await api.GET('/clubs/{clubId}/courts', { params })
    if (club.roles.some((r) => r !== 'ASSISTANT')) {
      const p = (await api.GET('/clubs/{clubId}/payments', { params })).data ?? null
      setPayments(p)
      setRefundDays(p?.refundDeadlineDays == null ? '' : String(p.refundDeadlineDays))
      setRetained(p?.refundRetainedCents ? String(p.refundRetainedCents / 100) : '')
    }
    setCourts(c.data ?? [])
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
          <BackButton onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    )

  if (vue === 'identite' && club && desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={`${club.name} · logo, couleur et adresse`} title="Identité" />
        {isAdmin ? (
          <BrandSettings key={club.id} club={club} desktop />
        ) : (
          <View style={styles.pad}>
            <Text style={desk.body}>Seul l’administrateur du club règle son identité.</Text>
          </View>
        )}
      </View>
    )

  if (vue === 'identite' && club)
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
          <Header style={desktop && deskScreen.header}>
            <Kicker style={desktop && deskScreen.kicker}>
              {club.name.toUpperCase()} · LOGO, COULEUR ET ADRESSE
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

  if (desktop && club) {
    const links = [
      { label: 'Espace club : calendrier et statistiques', path: '/espace-club/[id]', key: 'id' },
      { label: 'Ligues du club', path: '/ligues/[club]', key: 'club' },
      { label: 'Circuits multi-clubs', path: '/circuits/[club]', key: 'club' },
      {
        label: 'Animations : americano, mexicano, montante',
        path: '/animations/[club]',
        key: 'club',
      },
      { label: 'Réseau de clubs (multi-sites)', path: '/reseau/[club]', key: 'club' },
      { label: 'Écrans TV du club (Club Pro)', path: '/ecrans/[id]', key: 'id' },
    ] as const
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${club.name} · ${courts.length} piste${courts.length > 1 ? 's' : ''} · ${team.count} membre${team.count > 1 ? 's' : ''}`}
          title="Club"
        >
          {clubs && clubs.length > 1 ? (
            <Choices
              options={clubs.map((c) => ({ value: c.id, label: c.name }))}
              value={clubId}
              onChange={choose}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <Text style={styles.band}>Pistes</Text>
            {courts.map((c) => (
              <View key={c.id} style={styles.deskRow}>
                <Text style={[desk.bigPiste, styles.courtCell]}>P{c.position + 1}</Text>
                <View style={styles.rowText}>
                  <Text style={desk.pair}>{c.name}</Text>
                  <Text style={desk.body}>{courtDetail(c)}</Text>
                </View>
                {canEdit ? (
                  <Switch
                    value={c.active}
                    onChange={() => toggleCourt(c)}
                    label="Disponible"
                    accessibilityLabel={`${c.name} disponible`}
                  />
                ) : (
                  <Tag
                    label={c.active ? 'Disponible' : 'Indisponible'}
                    tone={c.active ? 'plain' : 'late'}
                  />
                )}
              </View>
            ))}
            {canEdit ? (
              <View style={[styles.deskRow, styles.addRow]}>
                <View style={styles.grow}>
                  <Field label="Nouvelle piste" value={courtName} onChangeText={setCourtName} />
                </View>
                <DeskButton label="Ajouter" onPress={addCourt} />
              </View>
            ) : null}
            {canEdit && courts.length ? (
              <>
                <Text style={styles.band}>Plan du club (mode TV)</Text>
                <View style={styles.pad}>
                  <DeskButton label="Ouvrir le plan du club" onPress={() => router.push('/plan')} />
                </View>
              </>
            ) : null}
            {payments ? (
              <>
                <Text style={styles.band}>Paiement en ligne</Text>
                <View style={styles.pad}>
                  <Text style={desk.body}>
                    {!payments.available
                      ? 'Paiement en ligne pas encore ouvert sur Padel JA.'
                      : payments.chargesEnabled
                        ? 'Compte Stripe actif : les inscriptions payantes se règlent en ligne et arrivent sur le compte du club.'
                        : payments.connected
                          ? 'Compte Stripe à compléter avant de recevoir des paiements.'
                          : 'Connectez le compte Stripe du club pour encaisser les inscriptions en ligne.'}
                  </Text>
                  {payments.disputes.map((d) => (
                    <Text key={d.paymentId} style={desk.body}>
                      ▲ Litige ouvert · {d.tournament} · {(d.amountCents / 100).toFixed(2)} €
                    </Text>
                  ))}
                </View>
              </>
            ) : null}
            {canEdit ? (
              <>
                <Text style={styles.band}>Outils du club</Text>
                {links.map((l) => (
                  <Pressable
                    key={l.path}
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({ pathname: l.path, params: { [l.key]: club.id } } as never)
                    }
                    style={({ hovered }) => [styles.linkRow, hovered && styles.hover]}
                  >
                    <Text style={desk.data}>{l.label}</Text>
                    <Text style={desk.data}>→</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
          </ScrollView>
          <View style={styles.team}>
            <ScrollView style={styles.grow}>
              <Text style={styles.band}>Équipe et rôles</Text>
              {team.list}
            </ScrollView>
            {team.form}
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {club
              ? `${club.name.toUpperCase()} · ${courts.length} PISTES · ${team.count} MEMBRES`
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
                <Switch
                  value={c.active}
                  onChange={() => toggleCourt(c)}
                  label="Disponible"
                  accessibilityLabel={`${c.name} disponible`}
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
              <Button
                label="Ouvrir le plan du club"
                variant="contour"
                arrow
                onPress={() => router.push('/plan')}
              />
            </>
          ) : null}

          <Text style={styles.section}>ÉQUIPE ET RÔLES</Text>
          {team.list}
          {team.form}

          <Button
            label="Créer un autre club"
            variant="discret"
            onPress={() => router.push('/club-nouveau')}
          />
          <BackButton onPress={() => router.replace('/')} />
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
  band: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  deskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  addRow: { alignItems: 'flex-end' },
  courtCell: { width: 90 },
  pad: { padding: 32, gap: 12 },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  hover: { backgroundColor: colors.blanc },
  team: { width: 540, borderLeftWidth: 1.5, borderColor: colors.encre },
})
