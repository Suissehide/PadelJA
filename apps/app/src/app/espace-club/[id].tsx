import {
  Button,
  Card,
  colors,
  fonts,
  H2,
  Header,
  KeyFigures,
  Kicker,
  Label,
  Meta,
  rules,
  Title,
  TournamentCard,
  useToastError,
} from '@padelja/design-system'
import { type ClubStats, STATUS_LABEL } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { MonthlyReportCard } from '@/components/MonthlyReportCard'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { saveCsv } from '@/lib/print'

const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`
const pct = (teams: number, capacity: number) =>
  capacity ? `${Math.round((100 * teams) / capacity)} %` : '—'
const date = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

function toCsv(s: ClubStats) {
  const rows = [
    [
      'Tournoi',
      'Date',
      'Statut',
      'Paires',
      'Places',
      'Remplissage',
      'Jours pour remplir',
      'En ligne (€)',
      'Sur place (€)',
    ],
    ...s.tournaments.map((t) => [
      t.name,
      t.startsOn,
      t.status,
      t.teams,
      t.capacity,
      pct(t.teams, t.capacity),
      t.daysToFill ?? '',
      (t.onlineCents / 100).toFixed(2).replace('.', ','),
      (t.onSiteCents / 100).toFixed(2).replace('.', ','),
    ]),
    [],
    ['Catégorie', 'Tournois', 'Paires', 'Places', 'Remplissage'],
    ...s.categories.map((c) => [
      c.label,
      c.tournaments,
      c.teams,
      c.capacity,
      pct(c.teams, c.capacity),
    ]),
    [],
    ['Joueur', 'Licence', 'Tournois', 'Catégories'],
    ...s.players.map((p) => [p.name, p.licence, p.tournaments, p.categories.join(', ')]),
  ]
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
}

/** Espace club (PJA-72) : le directeur suit calendrier, remplissage, encaissements et joueurs fidèles sans demander au JAP. */
export default function ClubSpace() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [s, setS] = useState<ClubStats | null>(null)
  const [, setError] = useToastError()
  const [apiKey, setApiKey] = useState<string | null>(null)
  const origin =
    typeof window === 'undefined' ? 'https://app.padelja.qwetle.fr' : window.location.origin
  const snippet = `<iframe src="${origin}/widget/${id}?n=5" width="100%" height="480" style="border:0" title="Tournois du club"></iframe>`

  async function newKey() {
    const res = await api.POST('/clubs/{clubId}/api-key', { params: { path: { clubId: id } } })
    if (res.data) setApiKey(res.data.key)
    else setError(errorMessage(res.error))
  }

  const [clubName, setClubName] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [embed, setEmbed] = useState(false)
  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClubName(data?.find((c) => c.id === id)?.name ?? null))
  }, [id])

  useEffect(() => {
    api
      .GET('/clubs/{clubId}/stats', { params: { path: { clubId: id } } })
      .then((res) => (res.data ? setS(res.data) : setError(errorMessage(res.error))))
  }, [id])

  const upcoming = s?.tournaments.filter((t) => t.upcoming).reverse() ?? []
  const past = s?.tournaments.filter((t) => !t.upcoming) ?? []
  const row = (t: ClubStats['tournaments'][number]) => (
    <Card key={t.id}>
      <Meta>
        {date(t.startsOn)} · {STATUS_LABEL[t.status as keyof typeof STATUS_LABEL] ?? t.status}
      </Meta>
      <Text
        style={styles.name}
        onPress={() => router.push({ pathname: '/tournoi/[id]', params: { id: t.id } })}
      >
        {t.name}
      </Text>
      <View style={styles.bar}>
        <View style={[styles.fill, { flex: Math.min(t.teams, t.capacity) }]} />
        <View style={{ flex: Math.max(t.capacity - t.teams, 0) }} />
      </View>
      <Meta>
        {t.teams}/{t.capacity} paires ({pct(t.teams, t.capacity)})
        {t.daysToFill !== null ? ` · complet en ${t.daysToFill} j` : ''} · en ligne{' '}
        {euros(t.onlineCents)} · sur place {euros(t.onSiteCents)}
      </Meta>
      <Meta>{t.events.map((e) => `${e.label} ${e.teams}/${e.capacity}`).join(' · ')}</Meta>
    </Card>
  )

  if (desktop) {
    const publicUrl = `${origin}/clubs/${id}`
    const card = (t: ClubStats['tournaments'][number]) => {
      const d = new Date(t.startsOn)
      const left = t.capacity - t.teams
      return (
        <View key={t.id} style={styles.cardCell}>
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
                ? 'Brouillon'
                : left <= 0
                  ? 'Complet'
                  : `${left} place${left > 1 ? 's' : ''}`
            }
            full={left <= 0}
            onPress={() => router.push({ pathname: '/tournoi/[id]', params: { id: t.id } })}
          />
        </View>
      )
    }
    return (
      <View style={styles.page}>
        <PageHeader kicker={clubName ?? ' '} title="Espace club">
          {s ? (
            <KeyFigures
              items={[
                { label: 'Tournois', value: s.totals.tournaments },
                { label: 'Joueurs', value: s.players.length },
                { label: 'Remplissage', value: `${Math.round(s.totals.fill * 100)} %` },
                {
                  label: 'Inscriptions',
                  value: `${Math.round((s.totals.onlineCents + s.totals.onSiteCents) / 100)} €`,
                },
              ]}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            <Text style={desk.h2}>Calendrier</Text>
            {upcoming.length ? null : <Text style={desk.body}>Aucun tournoi à venir.</Text>}
            <View style={styles.grid}>{upcoming.map(card)}</View>
            <DeskButton label="Nouveau tournoi →" onPress={() => router.push('/tournoi-nouveau')} />
            {s ? (
              <>
                <Text style={[desk.h2, styles.gapTop]}>Remplissage par catégorie</Text>
                {s.categories.length ? null : (
                  <Text style={desk.body}>
                    Pas encore d'inscriptions dans vos tournois publiés : le remplissage par
                    catégorie apparaîtra ici.
                  </Text>
                )}
                {s.categories.map((c) => (
                  <View key={c.label} style={styles.line}>
                    <Text style={[desk.data, styles.grow]}>{c.label}</Text>
                    <Text style={desk.data}>
                      {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/{c.capacity}{' '}
                      paires · {pct(c.teams, c.capacity)}
                    </Text>
                  </View>
                ))}
                <Text style={[desk.h2, styles.gapTop]}>Joueurs fidèles</Text>
                {s.players.length ? null : (
                  <Text style={desk.body}>
                    Aucun joueur n'a encore joué deux tournois de votre club.
                  </Text>
                )}
                {s.players.slice(0, 10).map((p) => (
                  <View key={p.licence} style={styles.line}>
                    <Text style={[desk.data, styles.grow]}>{p.name}</Text>
                    <Text style={desk.data}>
                      {p.tournaments} tournois · {p.categories.join(', ')}
                    </Text>
                  </View>
                ))}
                <Text style={[desk.h2, styles.gapTop]}>Bilan mensuel</Text>
                <MonthlyReportCard clubId={id} bare />
                {past.length ? <Text style={[desk.h2, styles.gapTop]}>Passés</Text> : null}
                {past.map((t) => (
                  <View key={t.id} style={styles.line}>
                    <Text style={[desk.data, styles.grow]}>
                      {date(t.startsOn)} · {t.name}
                    </Text>
                    <Text style={desk.data}>
                      {t.teams}/{t.capacity} paires · {euros(t.onlineCents + t.onSiteCents)}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
          <View style={desk.side}>
            <Text style={desk.h2}>Page publique du club</Text>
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
            <Text style={[desk.label, styles.link]} onPress={() => setEmbed(!embed)}>
              Intégrer sur le site du club
            </Text>
            {embed ? (
              <>
                <Text style={desk.body}>
                  Collez ce code dans une page de votre site (WordPress : bloc « HTML personnalisé
                  »).
                </Text>
                <Text selectable style={styles.code}>
                  {snippet}
                </Text>
                <Text style={desk.body}>
                  API en lecture : GET /api/v1/tournaments, en-tête x-api-key. Une nouvelle clé
                  révoque l’ancienne.
                </Text>
                {apiKey ? (
                  <Text selectable style={styles.code}>
                    {apiKey}
                  </Text>
                ) : null}
                <DeskButton label="Générer une clé d’API" tone="contour" onPress={newKey} />
              </>
            ) : null}
            <View style={styles.grow} />
            {s ? (
              <Text
                style={[desk.label, styles.link]}
                onPress={() => saveCsv('padelja-club.csv', toCsv(s))}
              >
                Exporter les statistiques en CSV
              </Text>
            ) : null}
            <Text style={[desk.label, styles.link]} onPress={() => router.push('/club')}>
              Pistes, équipe et rôles →
            </Text>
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
            {s ? `${s.totals.tournaments} TOURNOIS · ${s.totals.teams} PAIRES` : ''}
          </Kicker>
          <Title style={desktop && deskScreen.title}>Espace club</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {s ? (
            <>
              <View style={styles.tiles}>
                <View style={styles.tile}>
                  <Meta>REMPLISSAGE MOYEN</Meta>
                  <Text style={styles.big}>{Math.round(s.totals.fill * 100)} %</Text>
                </View>
                <View style={styles.tile}>
                  <Meta>ENCAISSÉ EN LIGNE</Meta>
                  <Text style={styles.big}>{euros(s.totals.onlineCents)}</Text>
                </View>
                <View style={styles.tile}>
                  <Meta>ENCAISSÉ SUR PLACE</Meta>
                  <Text style={styles.big}>{euros(s.totals.onSiteCents)}</Text>
                </View>
              </View>
              <View style={styles.inline}>
                <Button
                  label="Exporter en CSV"
                  variant="contour"
                  onPress={() => saveCsv('padelja-club.csv', toCsv(s))}
                />
                <Button
                  label="Page publique du club"
                  variant="contour"
                  onPress={() => router.push({ pathname: '/clubs/[id]', params: { id } })}
                />
                <Button
                  label="Équipe et rôles"
                  variant="discret"
                  onPress={() => router.push('/club')}
                />
              </View>
              <MonthlyReportCard clubId={id} />
              <H2>À VENIR ({upcoming.length})</H2>
              {upcoming.map(row)}
              <H2>REMPLISSAGE PAR CATÉGORIE</H2>
              {s.categories.length ? null : (
                <Meta>
                  Pas encore d'inscriptions dans vos tournois publiés : le remplissage par catégorie
                  apparaîtra ici.
                </Meta>
              )}
              {s.categories.map((c) => (
                <Label key={c.label}>
                  {c.label} · {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/
                  {c.capacity} paires ({pct(c.teams, c.capacity)})
                </Label>
              ))}
              <H2>JOUEURS FIDÈLES ({s.players.length})</H2>
              {s.players.length ? null : (
                <Meta>Aucun joueur n'a encore joué deux tournois de votre club.</Meta>
              )}
              {s.players.slice(0, 20).map((p) => (
                <Label key={p.licence}>
                  {p.name} · {p.tournaments} tournois · {p.categories.join(', ')}
                </Label>
              ))}
              <H2>WIDGET ET API (CLUB PRO)</H2>
              <Meta>
                Copier-coller ce code dans une page de votre site (WordPress : bloc « HTML
                personnalisé »). Options : n = nombre de tournois, couleur = code hexadécimal sans
                #.
              </Meta>
              <Text selectable style={styles.code}>
                {snippet}
              </Text>
              <Meta>
                API en lecture : GET /api/v1/tournaments et /api/v1/tournaments/CODE, en-tête
                x-api-key. La clé n’est montrée qu’une fois ; en générer une nouvelle révoque
                l’ancienne.
              </Meta>
              {apiKey ? (
                <Text selectable style={styles.code}>
                  {apiKey}
                </Text>
              ) : null}
              <View style={styles.inline}>
                <Button label="Générer une clé d’API" variant="contour" onPress={newKey} />
              </View>
              <H2>PASSÉS ({past.length})</H2>
              {past.map(row)}
            </>
          ) : null}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 900, width: '100%', alignSelf: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, minWidth: 180, gap: 4 },
  big: { fontFamily: fonts.display, fontSize: 32, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  bar: { flexDirection: 'row', height: 10, borderWidth: 1, borderColor: colors.encre },
  fill: { backgroundColor: colors.encre },
  deskMain: { padding: 32, gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  cardCell: { width: '48%', minWidth: 320 },
  gapTop: { marginTop: 20 },
  line: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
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
