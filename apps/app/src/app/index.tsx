import {
  BottomNav,
  Button,
  ClubLogo,
  colors,
  ErrorText,
  Field,
  fonts,
  KeyFigures,
  Kicker,
  LinkRow,
  Meta,
  ResultRow,
  rules,
  Status,
  Title,
  TournamentCard,
} from '@padelja/design-system'
import type { MyClub, PublicTournament, Tournament } from '@padelja/shared'
import { STATUS_LABEL, tournamentCodeSchema } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubDrawerButton } from '@/components/ClubDrawer'
import { DeskButton, desk, TableHead, TableRow, Tag } from '@/components/Desk'
import { FirstSteps, PlayerToo, useCurrentClub } from '@/components/Onboarding'
import {
  eventShortLabel,
  PageHeader,
  useDesktop,
  useTournamentProgress,
} from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { authClient } from '@/lib/auth'
import { devUserId } from '@/lib/devUser'
import { localeTag, tr } from '@/lib/i18n'
import { takePendingReturn } from '@/lib/loginRedirect'
import { AFTER_LOGIN, spaceHome } from '@/lib/space'
import { PENDING_INVITATION, storage } from '@/lib/storage'

/** Accueil commun iOS, Android et web : code tournoi (public) et, en dev, l'espace arbitre (route protégée). */
export default function Home() {
  const desktop = useDesktop()
  const { data: session, isPending } = authClient.useSession()
  const [code, setCode] = useState('')
  const [found, setFound] = useState<PublicTournament | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [mine, setMine] = useState<Tournament[] | null>(null)
  const [mineError, setMineError] = useState<string | null>(null)
  const [platformAdmin, setPlatformAdmin] = useState(false)
  // Aucun tournoi : les 3 étapes vers le premier (maquette Web · JA sans données, JV-A1 / JV-A2)
  const firstSteps = mine?.length === 0
  const current = useCurrentClub(firstSteps)

  // Marque blanche (PJA-99) : sur le sous-domaine ou le domaine d'un club, on ouvre la page du club ;
  // sinon, sans compte, l'accueil (réservé) ouvre la connexion
  // biome-ignore lint/correctness/useExhaustiveDependencies: quand la session est connue, puis à la déconnexion
  useEffect(() => {
    if (isPending) return
    // Compte de dev du seed (en-tête x-dev-user-id) : connecté sans session
    const toLogin = () =>
      devUserId().then((dev) => {
        if (!session && !dev) router.replace('/connexion')
      })
    if (Platform.OS !== 'web' || /^(localhost|127\.|\[::1\])/.test(window.location.hostname)) {
      toLogin()
      return
    }
    api
      .GET('/public/clubs/brand', { params: { query: { host: window.location.hostname } } })
      .then(({ data }) =>
        data ? router.replace({ pathname: '/clubs/[id]', params: { id: data.clubId } }) : toLogin(),
      )
      .catch(toLogin)
  }, [isPending, !!session])

  // Retour de connexion (lien magique, Google / Apple) : invitation en attente, sinon page réservée
  // demandée, sinon l'espace du compte (joueur sans club, sinon le dernier utilisé)
  useEffect(() => {
    if (!session) return
    storage.get(PENDING_INVITATION).then(async (token) => {
      if (token) return router.replace({ pathname: '/invitation', params: { token } })
      const back = await takePendingReturn()
      if (back) return router.replace(back as Href)
      if (!(await storage.get(AFTER_LOGIN))) return
      await storage.remove(AFTER_LOGIN)
      const home = await spaceHome()
      if (home !== '/') router.replace(home)
    })
  }, [session])

  useEffect(() => {
    if (session)
      api
        .GET('/me')
        .then(({ data }) => setPlatformAdmin(!!data?.platformAdmin && !data.impersonatedBy))
  }, [session])

  // Sans compte (après la déconnexion) : rien à lister, pas d'erreur « Connexion requise »
  useEffect(() => {
    if (isPending) return
    setMineError(null)
    devUserId().then((dev) => {
      if (!session && !dev) return setMine([])
      api
        .GET('/tournaments')
        .then(({ data, error }) => (data ? setMine(data) : setMineError(errorMessage(error))))
        .catch(() => setMineError(tr('error.offline')))
    })
  }, [session, isPending])

  async function search() {
    setFound(null)
    const parsed = tournamentCodeSchema.safeParse(code)
    if (!parsed.success) return setCodeError(tr('i.codeFait6Caracteres'))
    setCodeError(null)
    const { data, error } = await api.GET('/public/tournaments/{code}', {
      params: { path: { code: parsed.data } },
    })
    if (data) {
      setFound(data)
      router.push({ pathname: '/t/[code]', params: { code: data.code } })
    } else setCodeError(errorMessage(error))
  }

  // Bureau : la vue d'ensemble ; téléphone : le menu du tournoi
  const openTournament = (id: string) =>
    router.push({ pathname: desktop ? '/vue/[id]' : '/tournoi/[id]', params: { id } })
  const codeForm = (
    <>
      <Field
        label={tr('ja.codeTournoi')}
        value={code}
        onChangeText={setCode}
        onSubmitEditing={search}
        placeholder="K7M2QP"
        autoCapitalize="characters"
        autoCorrect={false}
        style={styles.input}
      />
      {codeError && <ErrorText>{codeError}</ErrorText>}
      <Button label={tr('i.voirTournoi')} arrow onPress={search} />
    </>
  )

  if (desktop && mine?.length)
    return <Dashboard mine={mine} name={session?.user.name ?? ''} open={openTournament} />

  if (desktop && firstSteps && current.club !== undefined)
    return (
      <ScrollView style={styles.page}>
        <PageHeader
          kicker={
            current.club
              ? tr('i.jugeArbitreMaj', { club: current.club.name })
              : tr('i.jugeArbitreCompteCree')
          }
          title={current.club ? tr('ja.accueil') : tr('i.bienvenue')}
        />
        <View style={styles.deskBody}>
          <View style={styles.deskMain}>
            <FirstSteps club={current.club} courts={current.courts} desktop />
          </View>
          <View style={styles.deskSide}>
            {codeForm}
            <PlayerToo />
            {platformAdmin ? (
              <Button
                label={tr('i.backOfficePlateforme')}
                variant="discret"
                onPress={() => router.push('/plateforme')}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    )

  if (desktop)
    return (
      <ScrollView style={styles.page}>
        <PageHeader kicker={tr('i.jugeArbitrePadel')} title={tr('ja.accueil')}>
          {session ? null : (
            <DeskButton label={tr('ja.seConnecter')} onPress={() => router.push('/connexion')} />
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
                  label={tr.label(STATUS_LABEL[t.status])}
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
                  {new Date(`${t.startsOn}T12:00:00`).toLocaleDateString(localeTag(), {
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
              <Text style={styles.text}>{tr('i.aucunTournoiPourInstant')}</Text>
            ) : null}
            {mine ? null : <Text style={styles.text}>{mineError ?? tr('common.loading')}</Text>}
          </View>
          <View style={styles.deskSide}>
            {codeForm}
            {session ? (
              <>
                <Text style={[styles.label, styles.section]}>{tr('ja.monCompte')}</Text>
                <Button
                  label={session.user.name || session.user.email}
                  variant="contour"
                  onPress={() => router.push('/compte')}
                />
                {platformAdmin ? (
                  <Button
                    label={tr('i.backOfficePlateforme')}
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

  if (mine?.length)
    return <MobileHome mine={mine} name={session?.user.name ?? ''} open={openTournament} />

  if (session && firstSteps && current.club !== undefined)
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Kicker>{current.club ? current.club.name.toUpperCase() : tr('ja.compteCree')}</Kicker>
            <Title>{current.club ? tr('i.accueilMaj') : tr('i.bienvenueMaj')}</Title>
          </View>
          <FirstSteps club={current.club} courts={current.courts} desktop={false} />
          {codeForm}
          <PlayerToo />
        </ScrollView>
      </SafeAreaView>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Kicker>{tr('i.jugeArbitrePadel')}</Kicker>
          <Title>{tr('ja.padelJa')}</Title>
        </View>

        {codeForm}
        {found && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{found.name}</Text>
            <Text style={styles.text}>
              {tr('i.texte', {
                clubName: found.clubName,
                startsOn: found.startsOn,
                endsOn: found.endsOn,
              })}
            </Text>
          </View>
        )}

        <Text style={[styles.label, styles.section]}>{tr('i.espaceArbitre')}</Text>
        {session ? (
          <>
            <Button label={tr('i.monClub')} onPress={() => router.push('/club')} />
            <Button
              label={tr('i.monCompte', { email: session.user.name || session.user.email })}
              variant="contour"
              onPress={() => router.push('/compte')}
            />
            {platformAdmin ? (
              <Button
                label={tr('i.backOfficePlateforme')}
                variant="discret"
                onPress={() => router.push('/plateforme')}
              />
            ) : null}
          </>
        ) : (
          <Button label={tr('ja.seConnecter')} onPress={() => router.push('/connexion')} />
        )}
        <Text style={[styles.label, styles.section]}>{tr('i.mesTournois')}</Text>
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
                  label={tr.label(STATUS_LABEL[t.status]).toUpperCase()}
                />
                <Text style={styles.cardTitle}>{t.name}</Text>
                <Text style={styles.text}>
                  {tr('i.code', { startsOn: t.startsOn, code: t.code })}
                </Text>
              </Pressable>
            ))}
            {mine.length === 0 ? (
              <Text style={styles.text}>{tr('i.aucunTournoiPourInstant')}</Text>
            ) : null}
            <Button
              label={tr('ja.nouveauTournoi')}
              arrow
              onPress={() => router.push('/tournoi-nouveau')}
            />
            <Button
              label={tr('ja.importerExportMoja')}
              variant="contour"
              onPress={() => router.push('/import')}
            />
          </>
        ) : (
          <Text style={styles.text}>{mineError ?? tr('common.loading')}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const COLUMNS = [
  {
    get label() {
      return tr('ja.statut')
    },
    width: 190,
  },
  {
    get label() {
      return tr('ja.tournoi')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('ja.date')
    },
    width: 170,
  },
  {
    get label() {
      return tr('ja.code')
    },
    width: 90,
  },
]

const styles = StyleSheet.create({
  dashMain: { padding: 32, gap: 16 },
  dashHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  hero: { backgroundColor: colors.piste, padding: 24, gap: 8 },
  heroKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  heroTitle: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 66,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
  },
  heroMeta: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  heroProgress: { flex: 1, gap: 10 },
  bar: { height: 6, backgroundColor: 'rgba(255,255,255,0.3)', maxWidth: 480 },
  barFill: { height: 6, backgroundColor: colors.blanc },
  heroButton: {
    backgroundColor: colors.blanc,
    height: 52,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  heroButtonLabel: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mContent: { padding: 16, gap: 14 },
  mTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mClub: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  mClubName: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre, flex: 1 },
  mAvatar: {
    width: 36,
    height: 36,
    backgroundColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mAvatarText: { fontFamily: fonts.display, fontSize: 16, color: colors.blanc },
  mHero: { backgroundColor: colors.piste, padding: 16, gap: 8 },
  mHeroTitle: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 38,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  mHeroButton: { alignSelf: 'flex-start', height: 44, marginTop: 6 },
  mH2: { fontFamily: fonts.display, fontSize: 28, color: colors.encre, textTransform: 'uppercase' },
  mList: { borderTopWidth: rules.ligne, borderColor: colors.encre, marginHorizontal: -16 },
  mRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  mDay: {
    width: 52,
    paddingVertical: 6,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.blanc,
    backgroundColor: colors.encre,
  },
  mRowTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  mArrow: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.encre },
  grow: { flex: 1 },
  deskBody: { flexDirection: 'row', padding: 32, gap: 40, alignItems: 'flex-start' },
  deskMain: { flex: 1 },
  deskSide: { width: 300, gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 520, width: '100%' },
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    marginBottom: 12,
  },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.encre },
  section: { marginTop: 24 },
  input: { fontFamily: fonts.display, fontSize: 26, letterSpacing: 4 },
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

const DONE = new Set(['FINISHED', 'EXPORTED'])
const dayOf = (iso: string) => new Date(`${iso}T12:00:00`)
const TODO: Partial<Record<Tournament['status'], string>> = {
  get DRAFT() {
    return tr('ja.ouvrirInscriptions')
  },
  get REGISTRATION_OPEN() {
    return tr('i.suivreInscriptions')
  },
  get REGISTRATION_CLOSED() {
    return tr('i.lancerTiragePlanning')
  },
  get IN_PROGRESS() {
    return tr('i.suivreJour')
  },
  get FINISHED() {
    return tr('i.exporterResultatsVersMoja')
  },
}

/** Accueil bureau du JA connecté (maquette Web 00 Accueil) : tournoi en cours, à venir, passés, à faire. */
function Dashboard({
  mine,
  name,
  open,
}: {
  mine: Tournament[]
  name: string
  open: (id: string) => void
}) {
  const live = mine.find((t) => t.status === 'IN_PROGRESS')
  const upcoming = mine
    .filter((t) => !DONE.has(t.status) && t !== live)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  const past = mine
    .filter((t) => DONE.has(t.status))
    .sort((a, b) => b.startsOn.localeCompare(a.startsOn))
  const todo = mine.filter((t) => TODO[t.status]).slice(0, 6)
  const { t: liveDetail, d: progress } = useTournamentProgress(live?.id)
  const [me, setMe] = useState('')
  useEffect(() => {
    api.GET('/me').then(({ data }) => setMe(data?.name ?? ''))
  }, [])
  const who = name || me
  const today = new Date().toLocaleDateString(localeTag(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return (
    <View style={styles.page}>
      <PageHeader
        kicker={`${who ? `${tr('i.bonjour', { name: who.split(' ')[0]?.toUpperCase() })} · ` : ''}${today.toUpperCase()}`}
        title={tr('ja.accueil')}
      >
        <KeyFigures
          items={[
            { label: tr('i.saison'), value: mine.length },
            { label: tr('mine.upcoming'), value: upcoming.length },
            { label: tr('mine.past'), value: past.length },
          ]}
        />
      </PageHeader>
      <View style={desk.columns}>
        <ScrollView style={desk.main} contentContainerStyle={styles.dashMain}>
          {live ? (
            <View style={styles.hero}>
              <Text style={styles.heroKicker}>{tr('i.coursAujourdHui')}</Text>
              <Text style={styles.heroTitle}>{live.name}</Text>
              <Text style={styles.heroMeta}>
                {[
                  ...(liveDetail?.events.map(eventShortLabel) ?? []),
                  tr('i.code2', { code: live.code }),
                ].join(' · ')}
              </Text>
              <View style={styles.heroRow}>
                <View style={styles.heroProgress}>
                  {progress && progress.total > 0 ? (
                    <>
                      <View style={styles.bar}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${Math.round((progress.done / progress.total) * 100)}%` },
                          ]}
                        />
                      </View>
                      <Text style={styles.heroMeta}>
                        {tr('i.matchsJouesSur', {
                          done: progress.done,
                          total: progress.total,
                          date: progress.estimatedEnd
                            ? tr('i.finEstimee', {
                                date: new Date(progress.estimatedEnd).toLocaleTimeString(
                                  localeTag(),
                                  { hour: '2-digit', minute: '2-digit' },
                                ),
                              })
                            : '',
                        })}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.heroMeta}>
                      {live.startsOn === live.endsOn
                        ? dayOf(live.startsOn).toLocaleDateString(localeTag())
                        : tr('i.texte2', {
                            value: dayOf(live.startsOn).toLocaleDateString(localeTag()),
                            value2: dayOf(live.endsOn).toLocaleDateString(localeTag()),
                          })}
                    </Text>
                  )}
                </View>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => open(live.id)}
                  style={styles.heroButton}
                >
                  <Text style={styles.heroButtonLabel}>{tr('i.ouvrirTournoi')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
          <View style={styles.dashHead}>
            <Text style={desk.h2}>{tr('mine.upcoming')}</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/tournois')}>
              <Text style={styles.link}>{tr('i.voirTousTournois')}</Text>
            </Pressable>
          </View>
          {upcoming.length ? null : <Meta>{tr('ja.aucunTournoiVenir')}</Meta>}
          {upcoming.map((t) => (
            <TournamentCard
              key={t.id}
              day={String(dayOf(t.startsOn).getDate())}
              month={dayOf(t.startsOn).toLocaleDateString(localeTag(), { month: 'short' })}
              title={t.name}
              events={tr('i.code3', { code: t.code })}
              places={tr.label(STATUS_LABEL[t.status])}
              onPress={() => open(t.id)}
            />
          ))}
          {past.length ? <Text style={desk.h2}>{tr('mine.past')}</Text> : null}
          {past.map((t) => (
            <Pressable key={t.id} onPress={() => open(t.id)}>
              <ResultRow
                mark={dayOf(t.startsOn).toLocaleDateString(localeTag(), {
                  day: '2-digit',
                  month: '2-digit',
                })}
                title={t.name}
                value={
                  t.status === 'EXPORTED' ? tr('i.exporteMoja') : tr.label(STATUS_LABEL[t.status])
                }
              />
            </Pressable>
          ))}
        </ScrollView>
        <View style={desk.side}>
          <Text style={desk.h2}>{tr('ja.faire')}</Text>
          {todo.length ? null : <Meta>{tr('ja.rienFairePourInstant')}</Meta>}
          {todo.map((t) => (
            <LinkRow
              key={t.id}
              title={TODO[t.status] ?? ''}
              detail={t.name}
              onPress={() => open(t.id)}
            />
          ))}
          <View style={styles.grow} />
          <Button
            label={tr('ja.nouveauTournoi')}
            arrow
            onPress={() => router.push('/tournoi-nouveau')}
          />
          <Button
            label={tr('ja.importerExportMoja')}
            variant="contour"
            onPress={() => router.push('/import')}
          />
        </View>
      </View>
    </View>
  )
}

/** Accueil mobile du JA (maquette App M0) : club, tournoi en cours, à venir, navigation du bas. */
function MobileHome({
  mine,
  name,
  open,
}: {
  mine: Tournament[]
  name: string
  open: (id: string) => void
}) {
  const [club, setClub] = useState<MyClub | null>(null)
  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClub(data?.[0] ?? null))
  }, [])
  const live = mine.find((t) => t.status === 'IN_PROGRESS')
  const upcoming = mine
    .filter((t) => !DONE.has(t.status) && t !== live)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.mContent}>
        <View style={styles.mTop}>
          <ClubDrawerButton route="" />
          <Pressable style={styles.mClub} onPress={() => router.push('/club')}>
            {club ? <ClubLogo name={club.name} image={club.logoUrl} size={36} round /> : null}
            <Text style={styles.mClubName} numberOfLines={2}>
              {club?.name.toUpperCase() ?? ''}
            </Text>
          </Pressable>
          <Pressable
            style={styles.mAvatar}
            accessibilityRole="link"
            onPress={() => router.push('/compte')}
          >
            <Text style={styles.mAvatarText}>{initials || '→'}</Text>
          </Pressable>
        </View>
        <Title>{tr('ja.accueil')}</Title>
        {live ? (
          <View style={styles.mHero}>
            <Text style={styles.heroKicker}>{tr('i.coursAujourdHui')}</Text>
            <Text style={styles.mHeroTitle}>{live.name}</Text>
            <Text style={styles.heroMeta}>{tr('i.code3', { code: live.code })}</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => open(live.id)}
              style={[styles.heroButton, styles.mHeroButton]}
            >
              <Text style={styles.heroButtonLabel}>{tr('i.ouvrir')}</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={styles.dashHead}>
          <Text style={styles.mH2}>{tr('mine.upcoming')}</Text>
          <Pressable accessibilityRole="link" onPress={() => router.push('/tournoi-nouveau')}>
            <Text style={styles.link}>{tr('i.nouveau')}</Text>
          </Pressable>
        </View>
        <View style={styles.mList}>
          {upcoming.map((t) => (
            <Pressable
              key={t.id}
              accessibilityRole="link"
              onPress={() => open(t.id)}
              style={styles.mRow}
            >
              <Text style={styles.mDay}>{dayOf(t.startsOn).getDate()}</Text>
              <View style={styles.grow}>
                <Text style={styles.mRowTitle} numberOfLines={1}>
                  {t.name}
                </Text>
                <Meta>{tr.label(STATUS_LABEL[t.status])}</Meta>
              </View>
              <Text style={styles.mArrow}>→</Text>
            </Pressable>
          ))}
          {upcoming.length ? null : <Meta>{tr('ja.aucunTournoiVenir')}</Meta>}
        </View>
      </ScrollView>
      <BottomNav
        items={[tr('ja.accueil'), tr('ja.tournois'), tr('ja.compte')]}
        active={tr('ja.accueil')}
        onSelect={(label) =>
          label === tr('ja.tournois')
            ? router.push('/tournois')
            : label === tr('ja.compte')
              ? router.push('/compte')
              : null
        }
      />
    </SafeAreaView>
  )
}
