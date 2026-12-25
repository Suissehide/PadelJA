import {
  Button,
  ClubLogo,
  clubPalette,
  colors,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  Title,
  TournamentCard,
  useToast,
} from '@padelja/design-system'
import {
  type ClubStats,
  type Tournament as ClubTournament,
  type MyClub,
  STATUS_LABEL,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskButton, DeskSide, desk } from '@/components/Desk'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

type Tournament = ClubStats['tournaments'][number]

const shortDate = (d: string) =>
  new Date(d).toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * Page publique du club : aperçu de l'en-tête vu par les joueurs, tournois affichés, brouillons
 * à publier (un tournoi apparaît dès que ses inscriptions sont ouvertes), derniers résultats, lien
 * et intégration sur le site du club (widget, API). Les chiffres internes sont dans « Statistiques ».
 */
export default function ClubPublicPage() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null)
  const [all, setAll] = useState<ClubTournament[]>([])
  const [club, setClub] = useState<MyClub | null>(null)
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [embed, setEmbed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const toast = useToast()
  const clubName = club?.name ?? null
  const origin =
    typeof window === 'undefined' ? 'https://app.padelja.qwetle.fr' : window.location.origin
  const publicUrl = `${origin}/clubs/${id}`
  const snippet = `<iframe src="${origin}/widget/${id}?n=5" width="100%" height="480" style="border:0" title="Tournois du club"></iframe>`

  const load = useCallback(async () => {
    const params = { params: { path: { clubId: id } } }
    const [clubs, stats, list] = await Promise.all([
      api.GET('/clubs'),
      api.GET('/clubs/{clubId}/stats', params),
      api.GET('/clubs/{clubId}/tournaments', params),
    ])
    setClub(clubs.data?.find((c) => c.id === id) ?? null)
    if (stats.data) setTournaments(stats.data.tournaments)
    else toast.error(errorMessage(stats.error))
    setAll(list.data ?? [])
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function newKey() {
    const res = await api.POST('/clubs/{clubId}/api-key', { params: { path: { clubId: id } } })
    if (res.data) setApiKey(res.data.key)
    else toast.error(errorMessage(res.error))
  }

  /** Ouvre les inscriptions d'un brouillon : il apparaît aussitôt sur la page publique. */
  async function publish(t: ClubTournament) {
    setBusy(t.id)
    const res = await api.POST('/tournaments/{tournamentId}/status', {
      params: { path: { tournamentId: t.id } },
      body: { status: 'REGISTRATION_OPEN' },
    })
    setBusy(null)
    if (!res.data) return toast.error(errorMessage(res.error))
    toast.success(tr('espaceClub.estSurPagePublique', { name: t.name }))
    load()
  }

  const today = new Date().toISOString().slice(0, 10)
  const upcoming = tournaments?.filter((t) => t.upcoming).reverse() ?? []
  const past = tournaments?.filter((t) => !t.upcoming).slice(0, 6) ?? []
  // Tournois du club pas encore visibles : brouillons à venir (les inscriptions ne sont pas ouvertes)
  const hidden = all.filter((t) => t.status === 'DRAFT' && t.endsOn >= today).reverse()
  const openTournament = (tid: string) =>
    router.push({ pathname: '/tournoi/[id]', params: { id: tid } })
  const openStats = () => router.push({ pathname: '/statistiques/[id]', params: { id } })
  // « depuis: club » : la page publique garde le menu du club pour revenir à l'espace club
  const openPage = () => router.push({ pathname: '/clubs/[id]', params: { id, depuis: 'club' } })
  const brand = clubPalette(colors, club?.color).piste

  const card = (t: Tournament) => {
    const d = new Date(t.startsOn)
    const left = t.capacity - t.teams
    return (
      <View key={t.id} style={desktop ? styles.cardCell : undefined}>
        <TournamentCard
          day={String(d.getDate())}
          month={d.toLocaleDateString(localeTag(), { month: 'short' })}
          title={t.name}
          club={tr.label(STATUS_LABEL[t.status as keyof typeof STATUS_LABEL]) ?? undefined}
          events={t.events
            .map((e) => tr.label(e.label.replace(/ Mixte$/, ' X').replace(/ (M|D)\w+$/, ' $1')))
            .join(' · ')}
          places={left <= 0 ? tr('espaceClub.complet') : tr.n('espaceClub.place', left)}
          full={left <= 0}
          onPress={() => openTournament(t.id)}
        />
      </View>
    )
  }

  // Aperçu de l'en-tête de la page publique, aux couleurs du club
  const preview = club ? (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={tr('espaceClub.ouvrirPagePublique')}
      onPress={openPage}
      style={[styles.preview, { backgroundColor: brand }]}
    >
      <ClubLogo
        name={club.name}
        image={club.logoUrl}
        color={brand}
        size={desktop ? 64 : 48}
        round
      />
      <View style={styles.grow}>
        <Text style={styles.previewName} numberOfLines={2}>
          {club.name}
        </Text>
        <Text style={styles.previewInfo}>
          {[club.city, tr.n('espaceClub.tournoiVenir', upcoming.length)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </Pressable>
  ) : null

  const hiddenBlock = hidden.length ? (
    <>
      {desktop ? (
        <Text style={[desk.h2, styles.gapTop]}>
          {tr('espaceClub.pasEncoreSurPage', { n: hidden.length })}
        </Text>
      ) : (
        <H2>{tr('espaceClub.pasEncoreSurPage2', { n: hidden.length })}</H2>
      )}
      <Text style={desk.body}>{tr('espaceClub.cesTournoisSontBrouillon')}</Text>
      {hidden.map((t) => (
        <View key={t.id} style={styles.line}>
          <Text style={[desk.data, styles.grow]} onPress={() => openTournament(t.id)}>
            {shortDate(t.startsOn)} · {t.name}
          </Text>
          <Text style={[desk.label, styles.link]} onPress={() => openTournament(t.id)}>
            {tr('ja.completer')}
          </Text>
          <Button
            label={busy === t.id ? tr('espaceClub.ouverture') : tr('ja.ouvrirInscriptions')}
            variant="contour"
            disabled={busy !== null}
            onPress={() => publish(t)}
          />
        </View>
      ))}
    </>
  ) : null

  const pastBlock = past.length ? (
    <>
      {desktop ? (
        <Text style={[desk.h2, styles.gapTop]}>{tr('espaceClub.derniersResultats')}</Text>
      ) : (
        <H2>{tr('espaceClub.derniersResultats2')}</H2>
      )}
      {past.map((t) => (
        <View key={t.id} style={styles.line}>
          <Text style={[desk.data, styles.grow]} onPress={() => openTournament(t.id)}>
            {shortDate(t.startsOn)} · {t.name}
          </Text>
          <Text style={desk.data}>{tr.n('espaceClub.paire', t.teams)}</Text>
        </View>
      ))}
    </>
  ) : null

  const addButtons = (
    <View style={styles.inline}>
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
  )

  const embedBlock = (
    <>
      <Text style={desk.body}>{tr('espaceClub.collezCeCodeDans')}</Text>
      <Text selectable style={styles.code}>
        {snippet}
      </Text>
      <Text style={desk.body}>{tr('espaceClub.apiLectureGetApi')}</Text>
      {apiKey ? (
        <Text selectable style={styles.code}>
          {apiKey}
        </Text>
      ) : null}
    </>
  )

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={clubName ?? ' '} title={tr('ja.pagePublique')} />
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            {preview}
            <Text style={[desk.h2, styles.gapTop]}>
              {tr('espaceClub.surPage', { n: upcoming.length })}
            </Text>
            {tournaments && !upcoming.length ? (
              <Text style={desk.body}>{tr('espaceClub.aucunTournoiVenirPage')}</Text>
            ) : null}
            <View style={styles.grid}>{upcoming.map(card)}</View>
            {hiddenBlock}
            {pastBlock}
            <Text style={[desk.h2, styles.gapTop]}>{tr('espaceClub.ajouterTournoi')}</Text>
            {addButtons}
          </ScrollView>
          <DeskSide>
            <Text style={desk.h2}>{tr('espaceClub.lienPage')}</Text>
            <View style={styles.urlBox}>
              <Text style={styles.url} selectable>
                {publicUrl.replace(/^https?:\/\//, '')}
              </Text>
              <Text style={desk.body}>{tr.n('espaceClub.tournoiVenir', upcoming.length)}</Text>
            </View>
            <DeskButton
              label={copied ? tr('share.linkCopied') : tr('share.copyLink')}
              tone="contour"
              onPress={async () => {
                await navigator.clipboard?.writeText(publicUrl)
                setCopied(true)
              }}
            />
            <DeskButton label={tr('espaceClub.ouvrirPage')} tone="contour" onPress={openPage} />
            <Text
              style={[desk.label, styles.link]}
              onPress={() => router.push('/club?vue=identite')}
            >
              {tr('espaceClub.modifierNomLogoCouleur')}
            </Text>
            <Text style={[desk.label, styles.link]} onPress={() => setEmbed(!embed)}>
              {tr('espaceClub.integrerSurSiteClub')}
            </Text>
            {embed ? (
              <>
                {embedBlock}
                <DeskButton
                  label={tr('espaceClub.genererCleApi')}
                  tone="contour"
                  onPress={newKey}
                />
              </>
            ) : null}
            <View style={styles.grow} />
            <Text style={[desk.label, styles.link]} onPress={openStats}>
              {tr('espaceClub.statistiquesClub')}
            </Text>
          </DeskSide>
        </View>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{clubName?.toUpperCase() ?? ' '}</Kicker>
          <Title>{tr('ja.pagePublique')}</Title>
        </Header>
        {preview}
        <Text selectable style={styles.url}>
          {publicUrl.replace(/^https?:\/\//, '')}
        </Text>
        <View style={styles.inline}>
          <Button label={tr('espaceClub.ouvrirPage')} variant="contour" onPress={openPage} />
          <Button
            label={tr('espaceClub.statistiquesClub2')}
            variant="discret"
            onPress={openStats}
          />
        </View>
        <H2>{tr('espaceClub.surPage2', { n: upcoming.length })}</H2>
        {tournaments && !upcoming.length ? <Meta>{tr('ja.aucunTournoiVenir')}</Meta> : null}
        {upcoming.map(card)}
        {hiddenBlock}
        {pastBlock}
        <H2>{tr('espaceClub.ajouterTournoi2')}</H2>
        {addButtons}
        <H2>{tr('espaceClub.widgetApiClubPro')}</H2>
        {embedBlock}
        <View style={styles.inline}>
          <Button label={tr('espaceClub.genererCleApi')} variant="contour" onPress={newKey} />
        </View>
        <BackButton onPress={() => router.replace('/club')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 900, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  deskMain: { padding: 32, gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  cardCell: { width: '48%', minWidth: 320 },
  grow: { flex: 1, minWidth: 0 },
  gapTop: { marginTop: 20 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20 },
  previewName: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 30,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  previewInfo: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.blanc, marginTop: 4 },
  urlBox: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 6,
  },
  url: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.piste },
  link: { textDecorationLine: 'underline', textAlign: 'center' },
  code: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.encre,
    borderWidth: 1,
    borderColor: colors.encre,
    padding: 8,
  },
})
