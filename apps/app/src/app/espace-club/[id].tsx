import {
  Button,
  colors,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  Title,
  TournamentCard,
  useToastError,
} from '@padelja/design-system'
import type { ClubStats } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskButton, desk } from '@/components/Desk'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

type Tournament = ClubStats['tournaments'][number]

/**
 * Page publique du club : son lien, les tournois que les joueurs y voient, et l'intégration sur le
 * site du club (widget, API). Les chiffres internes sont dans « Statistiques ».
 */
export default function ClubPublicPage() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null)
  const [clubName, setClubName] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [embed, setEmbed] = useState(false)
  const [, setError] = useToastError()
  const origin =
    typeof window === 'undefined' ? 'https://app.padelja.qwetle.fr' : window.location.origin
  const publicUrl = `${origin}/clubs/${id}`
  const snippet = `<iframe src="${origin}/widget/${id}?n=5" width="100%" height="480" style="border:0" title="Tournois du club"></iframe>`

  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClubName(data?.find((c) => c.id === id)?.name ?? null))
    api
      .GET('/clubs/{clubId}/stats', { params: { path: { clubId: id } } })
      .then((res) =>
        res.data ? setTournaments(res.data.tournaments) : setError(errorMessage(res.error)),
      )
  }, [id])

  async function newKey() {
    const res = await api.POST('/clubs/{clubId}/api-key', { params: { path: { clubId: id } } })
    if (res.data) setApiKey(res.data.key)
    else setError(errorMessage(res.error))
  }

  const upcoming = tournaments?.filter((t) => t.upcoming).reverse() ?? []
  const openTournament = (t: Tournament) =>
    router.push({ pathname: '/tournoi/[id]', params: { id: t.id } })
  const openStats = () => router.push({ pathname: '/statistiques/[id]', params: { id } })

  const card = (t: Tournament) => {
    const d = new Date(t.startsOn)
    const left = t.capacity - t.teams
    return (
      <View key={t.id} style={desktop ? styles.cardCell : undefined}>
        <TournamentCard
          day={String(d.getDate())}
          month={d.toLocaleDateString('fr-FR', { month: 'short' })}
          title={t.name}
          club={clubName ?? undefined}
          events={t.events
            .map((e) => e.label.replace(/ Mixte$/, ' X').replace(/ (M|D)\w+$/, ' $1'))
            .join(' · ')}
          places={
            t.status === 'DRAFT'
              ? 'Brouillon, pas encore visible'
              : left <= 0
                ? 'Complet'
                : `${left} place${left > 1 ? 's' : ''}`
          }
          full={left <= 0}
          onPress={() => openTournament(t)}
        />
      </View>
    )
  }

  const embedBlock = (
    <>
      <Text style={desk.body}>
        Collez ce code dans une page de votre site (WordPress : bloc « HTML personnalisé »). Options
        : n = nombre de tournois, couleur = code hexadécimal sans #.
      </Text>
      <Text selectable style={styles.code}>
        {snippet}
      </Text>
      <Text style={desk.body}>
        API en lecture : GET /api/v1/tournaments et /api/v1/tournaments/CODE, en-tête x-api-key. La
        clé n’est montrée qu’une fois ; une nouvelle clé révoque l’ancienne.
      </Text>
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
        <PageHeader kicker={clubName ?? ' '} title="Page publique" />
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            <Text style={desk.h2}>Ce que voient les joueurs</Text>
            {tournaments && !upcoming.length ? (
              <Text style={desk.body}>
                Aucun tournoi à venir : la page publique affiche les derniers résultats.
              </Text>
            ) : null}
            <View style={styles.grid}>{upcoming.map(card)}</View>
            <DeskButton label="Nouveau tournoi →" onPress={() => router.push('/tournoi-nouveau')} />
          </ScrollView>
          <View style={desk.side}>
            <Text style={desk.h2}>Lien de la page</Text>
            <View style={styles.urlBox}>
              <Text style={styles.url} selectable>
                {publicUrl.replace(/^https?:\/\//, '')}
              </Text>
              <Text style={desk.body}>
                {upcoming.length} tournoi{upcoming.length > 1 ? 's' : ''} à venir
              </Text>
            </View>
            <DeskButton
              label={copied ? 'Lien copié' : 'Copier le lien'}
              tone="contour"
              onPress={async () => {
                await navigator.clipboard?.writeText(publicUrl)
                setCopied(true)
              }}
            />
            <DeskButton
              label="Ouvrir la page"
              tone="contour"
              onPress={() => router.push({ pathname: '/clubs/[id]', params: { id } })}
            />
            <Text style={[desk.label, styles.link]} onPress={() => setEmbed(!embed)}>
              Intégrer sur le site du club
            </Text>
            {embed ? (
              <>
                {embedBlock}
                <DeskButton label="Générer une clé d’API" tone="contour" onPress={newKey} />
              </>
            ) : null}
            <View style={styles.grow} />
            <Text style={[desk.label, styles.link]} onPress={openStats}>
              Statistiques du club →
            </Text>
          </View>
        </View>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{clubName?.toUpperCase() ?? ' '}</Kicker>
          <Title>Page publique</Title>
        </Header>
        <Text selectable style={styles.url}>
          {publicUrl.replace(/^https?:\/\//, '')}
        </Text>
        <View style={styles.inline}>
          <Button
            label="Ouvrir la page"
            variant="contour"
            onPress={() => router.push({ pathname: '/clubs/[id]', params: { id } })}
          />
          <Button label="Statistiques du club" variant="discret" onPress={openStats} />
        </View>
        <H2>À VENIR ({upcoming.length})</H2>
        {tournaments && !upcoming.length ? <Meta>Aucun tournoi à venir.</Meta> : null}
        {upcoming.map(card)}
        <H2>WIDGET ET API (CLUB PRO)</H2>
        {embedBlock}
        <View style={styles.inline}>
          <Button label="Générer une clé d’API" variant="contour" onPress={newKey} />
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
  grow: { flex: 1 },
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
