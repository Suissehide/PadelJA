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
  useToastError,
} from '@padelja/design-system'
import { type ClubStats, STATUS_LABEL } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { desk } from '@/components/Desk'
import { MonthlyReportCard } from '@/components/MonthlyReportCard'
import { PageHeader, useDesktop } from '@/components/WebShell'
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

/**
 * Statistiques du club (PJA-72) : remplissage, encaissements, joueurs fidèles et bilan mensuel,
 * pour l'équipe du club seulement. La page vue par les joueurs est « Page publique ».
 */
export default function ClubStatsScreen() {
  const desktop = useDesktop()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [s, setS] = useState<ClubStats | null>(null)
  const [clubName, setClubName] = useState<string | null>(null)
  const [, setError] = useToastError()

  useEffect(() => {
    api.GET('/clubs').then(({ data }) => setClubName(data?.find((c) => c.id === id)?.name ?? null))
    api
      .GET('/clubs/{clubId}/stats', { params: { path: { clubId: id } } })
      .then((res) => (res.data ? setS(res.data) : setError(errorMessage(res.error))))
  }, [id])

  const upcoming = s?.tournaments.filter((t) => t.upcoming).reverse() ?? []
  const past = s?.tournaments.filter((t) => !t.upcoming) ?? []
  const exportCsv = () => s && saveCsv('padelja-club.csv', toCsv(s))

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={clubName ?? ' '} title="Statistiques">
          {s ? (
            <KeyFigures
              items={[
                { label: 'Tournois', value: s.totals.tournaments },
                { label: 'Joueurs fidèles', value: s.players.length },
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
            {s ? (
              <>
                <Text style={desk.h2}>Remplissage par catégorie</Text>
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
                {past.length ? <Text style={[desk.h2, styles.gapTop]}>Tournois passés</Text> : null}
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
            <Text style={desk.h2}>Bilan mensuel</Text>
            <MonthlyReportCard clubId={id} bare />
            <View style={styles.grow} />
            {s ? (
              <Text style={[desk.label, styles.link]} onPress={exportCsv}>
                Exporter les statistiques en CSV
              </Text>
            ) : null}
            <Text
              style={[desk.label, styles.link]}
              onPress={() => router.push({ pathname: '/espace-club/[id]', params: { id } })}
            >
              Page publique du club →
            </Text>
          </View>
        </View>
      </View>
    )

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
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{s ? `${s.totals.tournaments} TOURNOIS · ${s.totals.teams} PAIRES` : ''}</Kicker>
          <Title>Statistiques</Title>
        </Header>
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
            <Button label="Exporter en CSV" variant="contour" onPress={exportCsv} />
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
            <H2>PASSÉS ({past.length})</H2>
            {past.map(row)}
          </>
        ) : null}
        <BackButton onPress={() => router.replace('/club')} />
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
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  bar: { flexDirection: 'row', height: 10, borderWidth: 1, borderColor: colors.encre },
  fill: { backgroundColor: colors.encre },
  deskMain: { padding: 32, gap: 14 },
  gapTop: { marginTop: 20 },
  line: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  grow: { flex: 1 },
  link: { textDecorationLine: 'underline', textAlign: 'center' },
})
