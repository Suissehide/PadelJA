import {
  Button,
  colors,
  fonts,
  H2,
  Header,
  KeyFigures,
  Kicker,
  StatRow,
  Title,
  useToastError,
} from '@padelja/design-system'
import { type ClubStats, STATUS_LABEL } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { BackButton } from '@/components/BackButton'
import { DeskSide, desk } from '@/components/Desk'
import { MonthlyReportCard } from '@/components/MonthlyReportCard'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { saveCsv } from '@/lib/print'

const euros = (c: number) => tr.money(c, { cents: true })
const eurosRound = (c: number) => tr.money(Math.round(c / 100) * 100)
const decimal = (n: number) => tr.num(Math.round(n * 10) / 10)
const pct = (teams: number, capacity: number) =>
  capacity ? `${Math.round((100 * teams) / capacity)} %` : '—'
const date = (d: string) =>
  new Date(d).toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' })

type Row = ClubStats['tournaments'][number]

/** Chiffres clés de la page : un seul format (KeyFigures) pour le haut de page et chaque rubrique. */
function figures(s: ClubStats) {
  const n = s.tournaments.length
  const full = s.tournaments.filter((t) => t.daysToFill !== null)
  const cashed = s.totals.onlineCents + s.totals.onSiteCents
  return {
    head: [
      { label: tr('ja.tournois'), value: n },
      { label: tr('ja.paires'), value: s.totals.teams },
      { label: tr('statistiques.remplissage'), value: `${Math.round(s.totals.fill * 100)} %` },
      { label: tr('ja.encaisse'), value: eurosRound(cashed) },
    ],
    filling: [
      { label: tr('statistiques.pairesParTournoi'), value: n ? decimal(s.totals.teams / n) : '—' },
      { label: tr('statistiques.tournoisComplets'), value: `${full.length}/${n}` },
      {
        label: tr('statistiques.complet'),
        value: full.length
          ? `${decimal(full.reduce((a, t) => a + (t.daysToFill ?? 0), 0) / full.length)} j`
          : '—',
      },
    ],
    money: [
      { label: tr('mine.method.ONLINE'), value: eurosRound(s.totals.onlineCents) },
      { label: tr('ja.surPlace'), value: eurosRound(s.totals.onSiteCents) },
      { label: tr('statistiques.parTournoi'), value: n ? eurosRound(cashed / n) : '—' },
    ],
  }
}

/** Paires et recettes par mois de tournoi, sur les 12 derniers mois qui en ont. */
function monthly(s: ClubStats) {
  const months = new Map<string, { key: string; teams: number; cents: number }>()
  for (const t of s.tournaments) {
    const key = t.startsOn.slice(0, 7)
    const m = months.get(key) ?? { key, teams: 0, cents: 0 }
    m.teams += t.teams
    m.cents += t.onlineCents + t.onSiteCents
    months.set(key, m)
  }
  return [...months.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12)
    .map((m) => ({
      ...m,
      label: new Date(`${m.key}-01`).toLocaleDateString(localeTag(), {
        month: 'short',
        year: '2-digit',
      }),
    }))
}

function toCsv(s: ClubStats) {
  const rows = [
    [
      tr('ja.tournoi'),
      tr('ja.date'),
      tr('ja.statut'),
      tr('ja.paires'),
      tr('statistiques.places'),
      tr('statistiques.remplissage'),
      tr('statistiques.joursPourRemplir'),
      tr('statistiques.ligne'),
      tr('statistiques.surPlace'),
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
    [
      tr('ja.categorie'),
      tr('ja.tournois'),
      tr('ja.paires'),
      tr('statistiques.places'),
      tr('statistiques.remplissage'),
    ],
    ...s.categories.map((c) => [
      tr.label(c.label),
      c.tournaments,
      c.teams,
      c.capacity,
      pct(c.teams, c.capacity),
    ]),
    [],
    [
      tr('profile.player'),
      tr('player.licenceShort'),
      tr('ja.tournois'),
      tr('statistiques.categories'),
    ],
    ...s.players.map((p) => [
      p.name,
      p.licence,
      p.tournaments,
      p.categories.map(tr.label).join(', '),
    ]),
  ]
  return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
}

/**
 * Statistiques du club (PJA-72) : remplissage, encaissements, joueurs fidèles et bilan mensuel,
 * pour l'équipe du club seulement. La page vue par les joueurs est « Page publique ».
 * Une seule grammaire sur bureau et mobile : chiffres clés (KeyFigures) puis lignes StatRow.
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

  const exportCsv = () => s && saveCsv('padelja-club.csv', toCsv(s))
  const openPublic = () => router.push({ pathname: '/espace-club/[id]', params: { id } })
  const f = s ? figures(s) : null

  const section = (title: string, children: ReactNode) => (
    <View style={styles.section}>
      {desktop ? <Text style={desk.h2}>{title}</Text> : <H2>{title.toUpperCase()}</H2>}
      {children}
    </View>
  )

  const tournamentRow = (t: Row) => (
    <StatRow
      key={t.id}
      title={t.name}
      value={`${tr('vue.pairesSur', { a: t.teams, b: t.capacity })} · ${pct(t.teams, t.capacity)}`}
      bar={{ value: t.teams, max: t.capacity }}
      detail={[
        date(t.startsOn),
        tr.label(STATUS_LABEL[t.status as keyof typeof STATUS_LABEL]),
        t.daysToFill !== null
          ? tr('statistiques.complet2', { daysToFill: decimal(t.daysToFill) })
          : null,
        tr('statistiques.ligne2', { onlineCents: euros(t.onlineCents) }),
        tr('statistiques.surPlace2', { onSiteCents: euros(t.onSiteCents) }),
        t.events.length > 1
          ? t.events.map((e) => `${tr.label(e.label)} ${e.teams}/${e.capacity}`).join(', ')
          : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      onPress={() => router.push({ pathname: '/tournoi/[id]', params: { id: t.id } })}
    />
  )

  const content = (() => {
    if (!s || !f) return null
    const upcoming = s.tournaments.filter((t) => t.upcoming).reverse()
    const past = s.tournaments.filter((t) => !t.upcoming)
    const months = monthly(s)
    const maxTeams = Math.max(1, ...months.map((m) => m.teams))
    const maxLoyal = Math.max(1, ...s.players.map((p) => p.tournaments))
    const categories = [...s.categories].sort(
      (a, b) => (b.capacity ? b.teams / b.capacity : 0) - (a.capacity ? a.teams / a.capacity : 0),
    )
    return (
      <>
        {desktop ? null : <KeyFigures items={f.head} />}
        {section(tr('statistiques.remplissage'), <KeyFigures items={f.filling} />)}
        {section(tr('statistiques.encaissements'), <KeyFigures items={f.money} />)}
        {months.length
          ? section(
              tr('statistiques.pairesInscritesParMois'),
              <View style={styles.months}>
                {months.map((m) => (
                  <View
                    key={m.key}
                    style={styles.month}
                    accessible
                    accessibilityLabel={`${tr.label(m.label)} : ${tr.n('ja.paires', m.teams)}, ${euros(m.cents)}`}
                  >
                    <Text style={styles.monthValue}>{m.teams}</Text>
                    <View style={styles.monthTrack}>
                      <View
                        style={[
                          styles.monthBar,
                          { height: `${Math.round((100 * m.teams) / maxTeams)}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.monthLabel}>{tr.label(m.label)}</Text>
                  </View>
                ))}
              </View>,
            )
          : null}
        {upcoming.length
          ? section(tr('statistiques.venir', { n: upcoming.length }), upcoming.map(tournamentRow))
          : null}
        {section(
          tr('statistiques.remplissageParCategorie'),
          categories.length ? (
            categories.map((c) => (
              <StatRow
                key={c.label}
                title={tr.label(c.label)}
                value={`${tr('vue.pairesSur', { a: c.teams, b: c.capacity })} · ${pct(c.teams, c.capacity)}`}
                bar={{ value: c.teams, max: c.capacity }}
                detail={tr.n('ja.tournois', c.tournaments)}
              />
            ))
          ) : (
            <Text style={desk.body}>{tr('statistiques.pasEncoreInscriptionsDans')}</Text>
          ),
        )}
        {section(
          tr('statistiques.joueursFideles', { n: s.players.length }),
          s.players.length ? (
            s.players
              .slice(0, desktop ? 10 : 20)
              .map((p) => (
                <StatRow
                  key={p.licence}
                  title={p.name}
                  value={tr.n('ja.tournois', p.tournaments)}
                  bar={{ value: p.tournaments, max: maxLoyal }}
                  detail={p.categories.map(tr.label).join(', ')}
                />
              ))
          ) : (
            <Text style={desk.body}>{tr('statistiques.aucunJoueurEncoreJoue')}</Text>
          ),
        )}
        {past.length
          ? section(tr('statistiques.tournoisPasses', { n: past.length }), past.map(tournamentRow))
          : null}
      </>
    )
  })()

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader kicker={clubName ?? ' '} title={tr('ja.statistiques')}>
          {f ? <KeyFigures items={f.head} /> : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main} contentContainerStyle={styles.deskMain}>
            {content}
          </ScrollView>
          <DeskSide>
            <Text style={desk.h2}>{tr('statistiques.bilanMensuel')}</Text>
            <MonthlyReportCard clubId={id} bare />
            <View style={styles.grow} />
            {s ? (
              <Text style={[desk.label, styles.link]} onPress={exportCsv}>
                {tr('statistiques.exporterStatistiquesCsv')}
              </Text>
            ) : null}
            <Text style={[desk.label, styles.link]} onPress={openPublic}>
              {tr('statistiques.pagePubliqueClub')}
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
          <Title>{tr('ja.statistiques')}</Title>
        </Header>
        {content}
        {s ? (
          <>
            <MonthlyReportCard clubId={id} />
            <Button label={tr('ja.exporterCsv')} variant="contour" onPress={exportCsv} />
          </>
        ) : null}
        <BackButton onPress={() => router.replace('/club')} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 20, maxWidth: 900, width: '100%', alignSelf: 'center' },
  deskMain: { padding: 32, gap: 32 },
  section: { gap: 10 },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 180 },
  month: { flex: 1, alignItems: 'center', gap: 4, height: '100%', minWidth: 28 },
  monthTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  monthBar: { width: '100%', backgroundColor: colors.encre, minHeight: 2 },
  monthValue: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  monthLabel: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.grisTexte },
  grow: { flex: 1 },
  link: { textDecorationLine: 'underline', textAlign: 'center' },
})
