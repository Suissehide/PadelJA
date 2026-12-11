import {
  Button,
  colors,
  ErrorText,
  fonts,
  Header,
  Kicker,
  Meta,
  NextMatchCard,
  ResultRow,
  Title,
  TournamentCard,
} from '@padelja/design-system'
import type { MyTournaments } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { desk } from '@/components/Desk'
import { PlayerStats } from '@/components/PlayerStats'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

const STATUS: Record<string, string> = {
  CONFIRMED: 'Inscrite',
  WILDCARD: 'Wild card',
  QUALIFYING: 'Qualifications',
  WAITLIST: "Liste d'attente",
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Retirée',
}
const time = (d: string) =>
  new Date(d).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** Prochain match à jouer, tous tournois confondus. */
function nextMatch(d: MyTournaments | null) {
  return d?.tournaments
    .filter((t) => t.upcoming)
    .flatMap((t) => t.matches.filter((m) => m.scheduledAt && m.won === null).map((m) => ({ t, m })))
    .sort((a, b) => (a.m.scheduledAt ?? '').localeCompare(b.m.scheduledAt ?? ''))[0]
}

/** Espace joueur (PJA-65) : tous mes tournois Padel JA, convocations, résultats, agenda. */
export default function MyTournamentsScreen() {
  const desktop = useDesktop()
  const [d, setD] = useState<MyTournaments | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    api
      .GET('/me/tournaments')
      .then((res) => (res.data ? setD(res.data) : setError(errorMessage(res.error))))
  }, [])

  const webcal = d?.calendarUrl.replace(/^https?:/, 'webcal:')
  const open = (t: MyTournaments['tournaments'][number]) =>
    t.upcoming && t.convocationId
      ? router.push({ pathname: '/c/[id]', params: { id: t.convocationId } })
      : router.push({ pathname: '/t/[code]', params: { code: t.code } })
  const card = (t: MyTournaments['tournaments'][number]) => (
    <TournamentCard
      key={`${t.code}${t.event}`}
      day={String(new Date(t.startsOn).getDate())}
      month={new Date(t.startsOn).toLocaleDateString('fr-FR', { month: 'short' })}
      title={t.name}
      club={t.club}
      events={`${t.event} · avec ${t.pair}`}
      places={STATUS[t.status] ?? t.status}
      onPress={() => open(t)}
    />
  )

  if (desktop) {
    const upcoming = d?.tournaments.filter((t) => t.upcoming && t.status !== 'WAITLIST') ?? []
    const waiting = d?.tournaments.filter((t) => t.upcoming && t.status === 'WAITLIST') ?? []
    const past = d?.tournaments.filter((t) => !t.upcoming) ?? []
    const next = nextMatch(d)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        <PageHeader
          kicker={
            d
              ? `${d.stats.tournaments} tournoi${d.stats.tournaments > 1 ? 's' : ''} · ${d.stats.played} matchs · ${d.stats.won} victoire${d.stats.won > 1 ? 's' : ''}`
              : ''
          }
          title="Mes tournois"
        >
          {d ? (
            <Button
              label="Ajouter au calendrier (.ics)"
              variant="contour"
              onPress={() => webcal && Linking.openURL(webcal)}
            />
          ) : null}
        </PageHeader>
        {error ? <ErrorText style={styles.deskPad}>{error}</ErrorText> : null}
        <View style={styles.deskCols}>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>À venir</Text>
            {upcoming.length ? upcoming.map(card) : <Meta>Aucune inscription à venir.</Meta>}
            {next?.m.scheduledAt ? (
              <NextMatchCard
                compact
                kicker="Convocation"
                time={new Date(next.m.scheduledAt).toLocaleString('fr-FR', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                court={next.m.court}
                opponent={`${next.t.name} · contre ${next.m.opponent || 'adversaire à venir'}`}
              />
            ) : null}
          </View>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>Liste d'attente</Text>
            {waiting.length ? waiting.map(card) : <Meta>Aucune liste d'attente.</Meta>}
            {waiting.length ? <Meta>Tu seras prévenu si une place se libère.</Meta> : null}
          </View>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>Passés</Text>
            {past.length ? null : <Meta>Pas encore de tournoi joué.</Meta>}
            {past.map((t) => (
              <Pressable key={`${t.code}${t.event}`} onPress={() => open(t)}>
                <ResultRow
                  title={t.name}
                  meta={`${new Date(t.startsOn).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${t.event} · avec ${t.pair}`}
                  value={`${t.matches.filter((m) => m.won).length} V · ${t.matches.filter((m) => m.won === false).length} D`}
                />
              </Pressable>
            ))}
          </View>
        </View>
        {d ? (
          <View style={styles.deskPad}>
            <PlayerStats />
          </View>
        ) : null}
      </ScrollView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            {d
              ? `${d.stats.tournaments} TOURNOI${d.stats.tournaments > 1 ? 'S' : ''} · ${d.stats.played} MATCHS · ${d.stats.won} VICTOIRE${d.stats.won > 1 ? 'S' : ''}`
              : ''}
          </Kicker>
          <Title style={desktop && deskScreen.title}>Mes tournois</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {error ? <ErrorText>{error}</ErrorText> : null}
          {d && !d.tournaments.length ? (
            <Meta>
              Aucune inscription avec l'e-mail de ce compte. Inscrivez-vous avec la même adresse
              pour retrouver vos tournois ici.
            </Meta>
          ) : null}
          {d ? <PlayerStats /> : null}
          {d?.stats.categories.length ? (
            <Meta>Catégories jouées : {d.stats.categories.join(', ')}</Meta>
          ) : null}
          {d ? (
            <View style={styles.inline}>
              <Button
                label="Ajouter à mon agenda"
                onPress={() => webcal && Linking.openURL(webcal)}
              />
              <Button
                label={copied ? 'Lien copié' : 'Copier le lien du calendrier'}
                variant="contour"
                onPress={async () => {
                  // Google Agenda : « Autres agendas › À partir de l'URL »
                  if (Platform.OS === 'web') await navigator.clipboard.writeText(d.calendarUrl)
                  else await Share.share({ message: d.calendarUrl })
                  setCopied(true)
                }}
              />
            </View>
          ) : null}
          {(() => {
            const next = nextMatch(d)
            if (!next?.m.scheduledAt) return null
            const at = new Date(next.m.scheduledAt)
            return (
              <View style={styles.hero}>
                <Text style={styles.heroKicker}>
                  CONVOCATION ·{' '}
                  {at
                    .toLocaleDateString('fr-FR', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'short',
                    })
                    .toUpperCase()}
                </Text>
                <Text style={styles.heroTime}>
                  {at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  {next.m.court ? ` · ${next.m.court}` : ''}
                </Text>
                <Text style={styles.heroInfo}>
                  {next.t.name} · contre {next.m.opponent || 'adversaire à venir'}
                </Text>
              </View>
            )
          })()}
          {d?.tournaments.map((t) => (
            <View key={`${t.code}${t.event}`} style={[styles.item, !t.upcoming && styles.past]}>
              {card(t)}
              {t.matches.map((m, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: matchs dans l'ordre
                <Meta key={i} style={m.won === true && styles.win}>
                  {m.scheduledAt ? `${time(m.scheduledAt)} · ` : ''}
                  {m.court ? `${m.court} · ` : ''}contre {m.opponent || '?'}
                  {m.score ? ` · ${m.score}` : ''}
                  {m.won === null ? '' : m.won ? ' · gagné' : ' · perdu'}
                </Meta>
              ))}
              <View style={styles.inline}>
                {t.upcoming && t.convocationId ? (
                  <Button
                    label="Ma convocation"
                    variant="contour"
                    onPress={() =>
                      router.push({
                        pathname: '/c/[id]',
                        params: { id: t.convocationId as string },
                      })
                    }
                  />
                ) : null}
                <Button
                  label={t.upcoming ? 'Page du tournoi' : 'Résultats'}
                  variant="discret"
                  onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
                />
              </View>
            </View>
          ))}
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  deskPage: { flexGrow: 1 },
  deskPad: { padding: 32 },
  deskCols: { flexDirection: 'row', gap: 28, padding: 32 },
  deskCol: { flex: 1, minWidth: 0, gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { gap: 8 },
  hero: { backgroundColor: colors.piste, padding: 16, gap: 4 },
  heroKicker: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.blanc },
  heroTime: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 44,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  heroInfo: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.blanc },
  past: { opacity: 0.7 },
  name: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  win: { color: colors.encre, fontFamily: fonts.monoMedium },
})
