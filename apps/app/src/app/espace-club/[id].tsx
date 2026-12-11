import {
  Button,
  Card,
  colors,
  ErrorText,
  fonts,
  H2,
  Header,
  Kicker,
  Label,
  Meta,
  rules,
  Title,
} from '@padelja/design-system'
import { type ClubStats, STATUS_LABEL } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { MonthlyReportCard } from '@/components/MonthlyReportCard'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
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
  const [error, setError] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState<string | null>(null)
  const origin =
    typeof window === 'undefined' ? 'https://app.padelja.qwetle.fr' : window.location.origin
  const snippet = `<iframe src="${origin}/widget/${id}?n=5" width="100%" height="480" style="border:0" title="Tournois du club"></iframe>`

  async function newKey() {
    const res = await api.POST('/clubs/{clubId}/api-key', { params: { path: { clubId: id } } })
    if (res.data) setApiKey(res.data.key)
    else setError(errorMessage(res.error))
  }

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
          {error ? <ErrorText>{error}</ErrorText> : null}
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
              {s.categories.map((c) => (
                <Label key={c.label}>
                  {c.label} · {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/
                  {c.capacity} paires ({pct(c.teams, c.capacity)})
                </Label>
              ))}
              <H2>JOUEURS FIDÈLES ({s.players.length})</H2>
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
  code: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.encre,
    borderWidth: 1,
    borderColor: colors.encre,
    padding: 8,
  },
})
