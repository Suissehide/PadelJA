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

type Row = ClubStats['tournaments'][number]

/** Barre de remplissage : paires inscrites sur places offertes. */
function FillBar({ teams, capacity }: { teams: number; capacity: number }) {
  return (
    <View
      style={styles.bar}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: capacity, now: Math.min(teams, capacity) }}
    >
      <View style={[styles.fill, { flex: Math.min(teams, capacity) }]} />
      <View style={{ flex: Math.max(capacity - teams, 0) }} />
    </View>
  )
}

/** Indicateurs tirés des tournois publiés (moyennes par tournoi, part en ligne, délai de remplissage). */
function insights(s: ClubStats) {
  const n = s.tournaments.length
  const filled = s.tournaments.filter((t) => t.daysToFill !== null)
  const total = s.totals.onlineCents + s.totals.onSiteCents
  const best = s.categories
    .filter((c) => c.capacity > 0)
    .sort((a, b) => b.teams / b.capacity - a.teams / a.capacity)[0]
  return [
    {
      label: 'Paires par tournoi',
      value: n ? (s.totals.teams / n).toFixed(1).replace('.', ',') : '—',
    },
    { label: 'Recette par tournoi', value: n ? euros(total / n) : '—' },
    {
      label: 'Payé en ligne',
      value: total ? `${Math.round((100 * s.totals.onlineCents) / total)} %` : '—',
    },
    {
      label: 'Complet en moyenne',
      value: filled.length
        ? `${(filled.reduce((a, t) => a + (t.daysToFill ?? 0), 0) / filled.length).toFixed(1).replace('.', ',')} j`
        : '—',
    },
    { label: 'Tournois complets', value: `${filled.length}/${n}` },
    {
      label: 'Catégorie la plus remplie',
      value: best ? `${best.label} (${pct(best.teams, best.capacity)})` : '—',
    },
  ]
}

/** Paires et recettes par mois de tournoi, sur les 12 derniers mois qui en ont. */
function monthly(s: ClubStats) {
  const months = new Map<
    string,
    { key: string; teams: number; cents: number; tournaments: number }
  >()
  for (const t of s.tournaments) {
    const key = t.startsOn.slice(0, 7)
    const m = months.get(key) ?? { key, teams: 0, cents: 0, tournaments: 0 }
    m.teams += t.teams
    m.cents += t.onlineCents + t.onSiteCents
    m.tournaments++
    months.set(key, m)
  }
  return [...months.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12)
    .map((m) => ({
      ...m,
      label: new Date(`${m.key}-01`).toLocaleDateString('fr-FR', {
        month: 'short',
        year: '2-digit',
      }),
    }))
}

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
  const months = s ? monthly(s) : []
  const maxTeams = Math.max(1, ...months.map((m) => m.teams))
  const openTournament = (t: Row) =>
    router.push({ pathname: '/tournoi/[id]', params: { id: t.id } })

  const insightGrid = s ? (
    <View style={styles.tiles}>
      {insights(s).map((i) => (
        <View key={i.label} style={styles.tile}>
          <Meta>{i.label.toUpperCase()}</Meta>
          <Text style={styles.mid}>{i.value}</Text>
        </View>
      ))}
    </View>
  ) : null

  const monthChart = months.length ? (
    <View style={styles.months}>
      {months.map((m) => (
        <View
          key={m.key}
          style={styles.month}
          accessible
          accessibilityLabel={`${m.label} : ${m.teams} paires, ${euros(m.cents)}`}
        >
          <Text style={styles.monthValue}>{m.teams}</Text>
          <View style={styles.monthTrack}>
            <View
              style={[styles.monthBar, { height: `${Math.round((100 * m.teams) / maxTeams)}%` }]}
            />
          </View>
          <Text style={styles.monthLabel}>{m.label}</Text>
        </View>
      ))}
    </View>
  ) : null

  const deskTournament = (t: Row) => (
    <View key={t.id} style={styles.block}>
      <View style={styles.lineFlat}>
        <Text style={[desk.data, styles.grow, styles.linkText]} onPress={() => openTournament(t)}>
          {date(t.startsOn)} · {t.name}
        </Text>
        <Text style={desk.data}>
          {t.teams}/{t.capacity} paires · {pct(t.teams, t.capacity)}
          {t.daysToFill !== null ? ` · complet en ${t.daysToFill} j` : ''} ·{' '}
          {euros(t.onlineCents + t.onSiteCents)}
        </Text>
      </View>
      <FillBar teams={t.teams} capacity={t.capacity} />
      {t.events.length > 1 ? (
        <Text style={desk.small}>
          {t.events.map((e) => `${e.label} ${e.teams}/${e.capacity}`).join(' · ')}
        </Text>
      ) : null}
    </View>
  )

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
                <Text style={desk.h2}>Repères</Text>
                {insightGrid}
                {months.length ? (
                  <>
                    <Text style={[desk.h2, styles.gapTop]}>Paires inscrites par mois</Text>
                    {monthChart}
                  </>
                ) : null}
                {upcoming.length ? (
                  <Text style={[desk.h2, styles.gapTop]}>À venir ({upcoming.length})</Text>
                ) : null}
                {upcoming.map(deskTournament)}
                <Text style={[desk.h2, styles.gapTop]}>Remplissage par catégorie</Text>
                {s.categories.length ? null : (
                  <Text style={desk.body}>
                    Pas encore d'inscriptions dans vos tournois publiés : le remplissage par
                    catégorie apparaîtra ici.
                  </Text>
                )}
                {s.categories.map((c) => (
                  <View key={c.label} style={styles.block}>
                    <View style={styles.lineFlat}>
                      <Text style={[desk.data, styles.grow]}>{c.label}</Text>
                      <Text style={desk.data}>
                        {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/
                        {c.capacity} paires · {pct(c.teams, c.capacity)}
                      </Text>
                    </View>
                    <FillBar teams={c.teams} capacity={c.capacity} />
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
                {past.length ? (
                  <Text style={[desk.h2, styles.gapTop]}>Tournois passés ({past.length})</Text>
                ) : null}
                {past.map(deskTournament)}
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

  const row = (t: Row) => (
    <Card key={t.id}>
      <Meta>
        {date(t.startsOn)} · {STATUS_LABEL[t.status as keyof typeof STATUS_LABEL] ?? t.status}
      </Meta>
      <Text style={styles.name} onPress={() => openTournament(t)}>
        {t.name}
      </Text>
      <FillBar teams={t.teams} capacity={t.capacity} />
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
            <H2>REPÈRES</H2>
            {insightGrid}
            {months.length ? <H2>PAIRES INSCRITES PAR MOIS</H2> : null}
            {monthChart}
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
              <View key={c.label} style={styles.block}>
                <Label>
                  {c.label} · {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/
                  {c.capacity} paires ({pct(c.teams, c.capacity)})
                </Label>
                <FillBar teams={c.teams} capacity={c.capacity} />
              </View>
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
  mid: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.encre },
  block: { gap: 6, paddingVertical: 10, borderBottomWidth: 1.5, borderColor: colors.encre },
  lineFlat: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  linkText: { textDecorationLine: 'underline' },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 180 },
  month: { flex: 1, alignItems: 'center', gap: 4, height: '100%', minWidth: 28 },
  monthTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  monthBar: { width: '100%', backgroundColor: colors.piste, minHeight: 2 },
  monthValue: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  monthLabel: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.grisTexte },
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
