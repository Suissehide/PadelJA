import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { MyTournaments } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PlayerStats } from '@/components/PlayerStats'
import { DeskBody, deskScreen, useDesktop } from '@/components/WebShell'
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
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <View style={[styles.header, desktop && deskScreen.header]}>
          <Text style={[styles.kicker, desktop && deskScreen.kicker]}>
            {d
              ? `${d.stats.tournaments} TOURNOI${d.stats.tournaments > 1 ? 'S' : ''} · ${d.stats.played} MATCHS · ${d.stats.won} VICTOIRE${d.stats.won > 1 ? 'S' : ''}`
              : ''}
          </Text>
          <Text style={[styles.title, desktop && deskScreen.title]}>Mes tournois</Text>
        </View>
        <DeskBody desktop={desktop}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {d && !d.tournaments.length ? (
            <Text style={styles.meta}>
              Aucune inscription avec l'e-mail de ce compte. Inscrivez-vous avec la même adresse
              pour retrouver vos tournois ici.
            </Text>
          ) : null}
          {d ? <PlayerStats /> : null}
          {d?.stats.categories.length ? (
            <Text style={styles.meta}>Catégories jouées : {d.stats.categories.join(', ')}</Text>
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
            const next = d?.tournaments
              .filter((t) => t.upcoming)
              .flatMap((t) =>
                t.matches.filter((m) => m.scheduledAt && m.won === null).map((m) => ({ t, m })),
              )
              .sort((a, b) => (a.m.scheduledAt ?? '').localeCompare(b.m.scheduledAt ?? ''))[0]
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
            <View key={`${t.code}${t.event}`} style={[styles.card, !t.upcoming && styles.past]}>
              <View style={styles.cardTop}>
                <View style={styles.dateBlock}>
                  <Text style={styles.dateDay}>{new Date(t.startsOn).getDate()}</Text>
                  <Text style={styles.dateMonth}>
                    {new Date(t.startsOn)
                      .toLocaleDateString('fr-FR', { month: 'short' })
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={styles.cardText}>
                  <Text style={styles.name}>{t.name}</Text>
                  <Text style={styles.meta}>{t.club}</Text>
                  <Text style={styles.label}>
                    {t.event} · {t.pair} ·{' '}
                    <Text style={styles.status}>{STATUS[t.status] ?? t.status}</Text>
                  </Text>
                </View>
              </View>
              {t.matches.map((m, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: matchs dans l'ordre
                <Text key={i} style={[styles.meta, m.won === true && styles.win]}>
                  {m.scheduledAt ? `${time(m.scheduledAt)} · ` : ''}
                  {m.court ? `${m.court} · ` : ''}contre {m.opponent || '?'}
                  {m.score ? ` · ${m.score}` : ''}
                  {m.won === null ? '' : m.won ? ' · gagné' : ' · perdu'}
                </Text>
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
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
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
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    padding: 12,
    gap: 6,
    backgroundColor: colors.blanc,
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  cardText: { flex: 1, gap: 2 },
  dateBlock: {
    width: 64,
    height: 64,
    backgroundColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
    margin: -12,
    marginRight: 0,
  },
  dateDay: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.blanc },
  dateMonth: { fontFamily: fonts.monoBold, fontSize: 10, color: colors.blanc },
  status: { color: colors.piste },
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
  label: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  win: { color: colors.encre, fontFamily: fonts.monoMedium },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
