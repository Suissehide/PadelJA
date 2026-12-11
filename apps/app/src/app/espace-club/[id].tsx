import { Button, colors, fonts, rules } from '@padelja/design-system'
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
    <View key={t.id} style={styles.card}>
      <Text style={styles.meta}>
        {date(t.startsOn)} · {STATUS_LABEL[t.status as keyof typeof STATUS_LABEL] ?? t.status}
      </Text>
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
      <Text style={styles.meta}>
        {t.teams}/{t.capacity} paires ({pct(t.teams, t.capacity)})
        {t.daysToFill !== null ? ` · complet en ${t.daysToFill} j` : ''} · en ligne{' '}
        {euros(t.onlineCents)} · sur place {euros(t.onSiteCents)}
      </Text>
      <Text style={styles.meta}>
        {t.events.map((e) => `${e.label} ${e.teams}/${e.capacity}`).join(' · ')}
      </Text>
    </View>
  )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {s ? `${s.totals.tournaments} TOURNOIS · ${s.totals.teams} PAIRES` : ''}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Espace club</Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {s ? (
            <>
              <View style={styles.tiles}>
                <View style={styles.tile}>
                  <Text style={styles.meta}>REMPLISSAGE MOYEN</Text>
                  <Text style={styles.big}>{Math.round(s.totals.fill * 100)} %</Text>
                </View>
                <View style={styles.tile}>
                  <Text style={styles.meta}>ENCAISSÉ EN LIGNE</Text>
                  <Text style={styles.big}>{euros(s.totals.onlineCents)}</Text>
                </View>
                <View style={styles.tile}>
                  <Text style={styles.meta}>ENCAISSÉ SUR PLACE</Text>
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
              <Text style={styles.h2}>À VENIR ({upcoming.length})</Text>
              {upcoming.map(row)}
              <Text style={styles.h2}>REMPLISSAGE PAR CATÉGORIE</Text>
              {s.categories.map((c) => (
                <Text key={c.label} style={styles.label}>
                  {c.label} · {c.tournaments} tournoi{c.tournaments > 1 ? 's' : ''} · {c.teams}/
                  {c.capacity} paires ({pct(c.teams, c.capacity)})
                </Text>
              ))}
              <Text style={styles.h2}>JOUEURS FIDÈLES ({s.players.length})</Text>
              {s.players.slice(0, 20).map((p) => (
                <Text key={p.licence} style={styles.label}>
                  {p.name} · {p.tournaments} tournois · {p.categories.join(', ')}
                </Text>
              ))}
              <Text style={styles.h2}>WIDGET ET API (CLUB PRO)</Text>
              <Text style={styles.meta}>
                Copier-coller ce code dans une page de votre site (WordPress : bloc « HTML
                personnalisé »). Options : n = nombre de tournois, couleur = code hexadécimal sans
                #.
              </Text>
              <Text selectable style={styles.code}>
                {snippet}
              </Text>
              <Text style={styles.meta}>
                API en lecture : GET /api/v1/tournaments et /api/v1/tournaments/CODE, en-tête
                x-api-key. La clé n’est montrée qu’une fois ; en générer une nouvelle révoque
                l’ancienne.
              </Text>
              {apiKey ? (
                <Text selectable style={styles.code}>
                  {apiKey}
                </Text>
              ) : null}
              <View style={styles.inline}>
                <Button label="Générer une clé d’API" variant="contour" onPress={newKey} />
              </View>
              <Text style={styles.h2}>PASSÉS ({past.length})</Text>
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
  header: {
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 12,
    gap: 6,
  },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
  },
  h2: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 12,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, minWidth: 180, gap: 4 },
  big: { fontFamily: fonts.display, fontSize: 32, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  bar: { flexDirection: 'row', height: 10, borderWidth: 1, borderColor: colors.encre },
  fill: { backgroundColor: colors.encre },
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  code: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.encre,
    borderWidth: 1,
    borderColor: colors.encre,
    padding: 8,
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
