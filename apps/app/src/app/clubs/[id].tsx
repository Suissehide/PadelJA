import { Button, colors, fonts, rules } from '@padelja/design-system'
import type { PublicClub } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useState } from 'react'
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { api, errorMessage } from '@/lib/api'

const date = (d: string) =>
  new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })

/** Page publique du club (PJA-72) : calendrier des tournois, inscriptions ouvertes en tête, sans compte. */
export default function PublicClubPage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [c, setC] = useState<PublicClub | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .GET('/public/clubs/{clubId}', { params: { path: { clubId: id } } })
      .then((res) => (res.data ? setC(res.data) : setError(errorMessage(res.error))))
  }, [id])

  const upcoming = (c?.tournaments.filter((t) => t.upcoming) ?? []).sort(
    (a, b) =>
      Number(b.registrationOpen) - Number(a.registrationOpen) ||
      a.startsOn.localeCompare(b.startsOn),
  )
  const past = (c?.tournaments.filter((t) => !t.upcoming) ?? []).reverse()
  return (
    <SafeAreaView style={styles.page}>
      {c ? (
        <Head>
          <title>{`Tournois de padel · ${c.name}`}</title>
          <meta
            name="description"
            content={`Calendrier des tournois de padel de ${c.name}${c.city ? ` (${c.city})` : ''}.`}
          />
        </Head>
      ) : null}
      <ScrollView contentContainerStyle={styles.content}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {c ? (
          <>
            <View style={[styles.header, c.color ? { borderColor: c.color } : null]}>
              {c.logoUrl ? (
                <Image source={{ uri: c.logoUrl }} style={styles.logo} resizeMode="contain" />
              ) : null}
              <Text style={styles.kicker}>
                {[c.city, c.address].filter(Boolean).join(' · ').toUpperCase()}
              </Text>
              <Text style={styles.title}>{c.name}</Text>
            </View>
            <Text style={styles.h2}>TOURNOIS À VENIR</Text>
            {upcoming.length ? null : (
              <Text style={styles.meta}>Pas de tournoi annoncé pour le moment.</Text>
            )}
            {upcoming.map((t) => (
              <View key={t.code} style={styles.card}>
                <Text style={styles.meta}>
                  {date(t.startsOn)} · {t.events.join(', ')}
                </Text>
                <Text style={styles.name}>{t.name}</Text>
                <View style={styles.inline}>
                  {t.registrationOpen ? (
                    <Button
                      label="S'inscrire"
                      onPress={() =>
                        router.push({ pathname: '/inscription/[code]', params: { code: t.code } })
                      }
                    />
                  ) : null}
                  <Button
                    label="Voir le tournoi"
                    variant="contour"
                    onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
                  />
                </View>
              </View>
            ))}
            {past.length ? <Text style={styles.h2}>DÉJÀ JOUÉS</Text> : null}
            {past.map((t) => (
              <Text
                key={t.code}
                style={styles.past}
                onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
              >
                {date(t.startsOn)} · {t.name} · résultats →
              </Text>
            ))}
          </>
        ) : null}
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
  logo: { width: 96, height: 64 },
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
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 6 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  past: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre, paddingVertical: 4 },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
