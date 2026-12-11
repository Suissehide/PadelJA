import { Button, colors, fonts, rules, Status } from '@padelja/design-system'
import type { PublicTournament, Tournament } from '@padelja/shared'
import { STATUS_LABEL, tournamentCodeSchema } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk, TableHead, TableRow, Tag } from '@/components/Desk'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'
import { PENDING_INVITATION, storage } from '@/lib/storage'

/** Accueil commun iOS, Android et web : code tournoi (public) et, en dev, l'espace arbitre (route protégée). */
export default function Home() {
  const desktop = useDesktop()
  const { data: session } = authClient.useSession()
  const [code, setCode] = useState('')
  const [found, setFound] = useState<PublicTournament | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [mine, setMine] = useState<Tournament[] | null>(null)
  const [mineError, setMineError] = useState<string | null>(null)
  const [platformAdmin, setPlatformAdmin] = useState(false)

  // Marque blanche (PJA-99) : sur le sous-domaine ou le domaine d'un club, on ouvre la page du club
  useEffect(() => {
    if (Platform.OS !== 'web' || /^(localhost|127\.|\[::1\])/.test(window.location.hostname)) return
    api
      .GET('/public/clubs/brand', { params: { query: { host: window.location.hostname } } })
      .then(({ data }) => {
        if (data) router.replace({ pathname: '/clubs/[id]', params: { id: data.clubId } })
      })
  }, [])

  // Retour de connexion avec une invitation en attente : on la reprend
  useEffect(() => {
    if (!session) return
    storage.get(PENDING_INVITATION).then((token) => {
      if (token) router.replace({ pathname: '/invitation', params: { token } })
    })
  }, [session])

  useEffect(() => {
    if (session)
      api
        .GET('/me')
        .then(({ data }) => setPlatformAdmin(!!data?.platformAdmin && !data.impersonatedBy))
  }, [session])

  useEffect(() => {
    api
      .GET('/tournaments')
      .then(({ data, error }) => (data ? setMine(data) : setMineError(errorMessage(error))))
      .catch(() => setMineError('Serveur injoignable'))
  }, [])

  async function search() {
    setFound(null)
    const parsed = tournamentCodeSchema.safeParse(code)
    if (!parsed.success) return setCodeError('Le code fait 6 caractères (ex. K7M2QP)')
    setCodeError(null)
    const { data, error } = await api.GET('/public/tournaments/{code}', {
      params: { path: { code: parsed.data } },
    })
    if (data) {
      setFound(data)
      router.push({ pathname: '/t/[code]', params: { code: data.code } })
    } else setCodeError(errorMessage(error))
  }

  const openTournament = (id: string) => router.push({ pathname: '/tournoi/[id]', params: { id } })
  const codeForm = (
    <>
      <Text style={styles.label}>CODE DU TOURNOI</Text>
      <TextInput
        value={code}
        onChangeText={setCode}
        onSubmitEditing={search}
        placeholder="K7M2QP"
        autoCapitalize="characters"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel="Code du tournoi"
      />
      {codeError && <Text style={styles.error}>{codeError}</Text>}
      <Button label="Voir le tournoi" arrow onPress={search} />
    </>
  )

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader kicker="JUGE-ARBITRE · PADEL" title="Mes tournois">
          <DeskButton
            label="Nouveau tournoi"
            tone="piste"
            onPress={() => router.push('/tournoi-nouveau')}
          />
          <DeskButton label="Import MOJA" tone="contour" onPress={() => router.push('/import')} />
          {session ? (
            <DeskButton label="Mon club" tone="contour" onPress={() => router.push('/club')} />
          ) : (
            <DeskButton label="Se connecter" onPress={() => router.push('/connexion')} />
          )}
        </PageHeader>
        <View style={styles.deskBody}>
          <View style={styles.deskMain}>
            <TableHead columns={COLUMNS} />
            {mine?.map((t) => (
              <TableRow
                key={t.id}
                columns={COLUMNS}
                live={t.status === 'IN_PROGRESS'}
                onPress={() => openTournament(t.id)}
              >
                <Tag
                  label={STATUS_LABEL[t.status]}
                  tone={
                    t.status === 'IN_PROGRESS' ? 'live' : t.status === 'FINISHED' ? 'done' : 'plain'
                  }
                />
                <Text
                  style={[desk.pair, t.status === 'IN_PROGRESS' && desk.onLive]}
                  numberOfLines={1}
                >
                  {t.name}
                </Text>
                <Text style={[desk.data, t.status === 'IN_PROGRESS' && desk.onLive]}>
                  {new Date(`${t.startsOn}T12:00:00`).toLocaleDateString('fr-FR', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
                <Text style={[desk.data, t.status === 'IN_PROGRESS' && desk.onLive]}>{t.code}</Text>
              </TableRow>
            ))}
            {mine && mine.length === 0 ? (
              <Text style={styles.text}>Aucun tournoi pour l'instant.</Text>
            ) : null}
            {mine ? null : <Text style={styles.text}>{mineError ?? 'Chargement…'}</Text>}
          </View>
          <View style={styles.deskSide}>
            {codeForm}
            {session ? (
              <>
                <Text style={[styles.label, styles.section]}>MON COMPTE</Text>
                <Button
                  label={session.user.name || session.user.email}
                  variant="contour"
                  onPress={() => router.push('/compte')}
                />
                {platformAdmin ? (
                  <Button
                    label="Back-office plateforme"
                    variant="discret"
                    onPress={() => router.push('/plateforme')}
                  />
                ) : null}
              </>
            ) : null}
          </View>
        </View>
      </ScrollView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>JUGE-ARBITRE · PADEL</Text>
          <Text style={styles.title}>PADEL JA</Text>
        </View>

        {codeForm}
        {found && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{found.name}</Text>
            <Text style={styles.text}>
              {found.clubName} · du {found.startsOn} au {found.endsOn}
            </Text>
          </View>
        )}

        <Text style={[styles.label, styles.section]}>ESPACE ARBITRE</Text>
        {session ? (
          <>
            <Button label="Mon club" onPress={() => router.push('/club')} />
            <Button
              label={`Mon compte · ${session.user.name || session.user.email}`}
              variant="contour"
              onPress={() => router.push('/compte')}
            />
            {platformAdmin ? (
              <Button
                label="Back-office plateforme"
                variant="discret"
                onPress={() => router.push('/plateforme')}
              />
            ) : null}
          </>
        ) : (
          <Button label="Se connecter" onPress={() => router.push('/connexion')} />
        )}
        <Text style={[styles.label, styles.section]}>MES TOURNOIS</Text>
        {mine ? (
          <>
            {mine.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="link"
                onPress={() => openTournament(t.id)}
                style={styles.card}
              >
                <Status
                  status={t.status === 'IN_PROGRESS' ? 'direct' : 'attente'}
                  label={STATUS_LABEL[t.status].toUpperCase()}
                />
                <Text style={styles.cardTitle}>{t.name}</Text>
                <Text style={styles.text}>
                  {t.startsOn} · code {t.code}
                </Text>
              </Pressable>
            ))}
            {mine.length === 0 ? (
              <Text style={styles.text}>Aucun tournoi pour l'instant.</Text>
            ) : null}
            <Button label="Nouveau tournoi" arrow onPress={() => router.push('/tournoi-nouveau')} />
            <Button
              label="Importer un export MOJA"
              variant="contour"
              onPress={() => router.push('/import')}
            />
          </>
        ) : (
          <Text style={styles.text}>{mineError ?? 'Chargement…'}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const COLUMNS = [
  { label: 'Statut', width: 220 },
  { label: 'Tournoi', flex: 1 },
  { label: 'Date', width: 220 },
  { label: 'Code', width: 100 },
]

const styles = StyleSheet.create({
  deskBody: { flexDirection: 'row', padding: 32, gap: 40, alignItems: 'flex-start' },
  deskMain: { flex: 1 },
  deskSide: { width: 340, gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 520, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    marginBottom: 12,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 64, color: colors.encre },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  section: { marginTop: 24 },
  input: {
    height: 52,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    paddingHorizontal: 16,
    fontFamily: fonts.display,
    fontSize: 26,
    letterSpacing: 4,
    color: colors.encre,
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
  card: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  text: { fontFamily: fonts.mono, fontSize: 15, color: colors.encre, lineHeight: 22 },
})
