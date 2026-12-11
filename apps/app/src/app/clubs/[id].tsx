import {
  Button,
  Card,
  colors,
  ErrorText,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  Title,
} from '@padelja/design-system'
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
        {error ? <ErrorText>{error}</ErrorText> : null}
        {c ? (
          <>
            <Header style={c.color ? { borderColor: c.color } : null}>
              {c.logoUrl ? (
                <Image source={{ uri: c.logoUrl }} style={styles.logo} resizeMode="contain" />
              ) : null}
              <Kicker>{[c.city, c.address].filter(Boolean).join(' · ').toUpperCase()}</Kicker>
              <Title>{c.name}</Title>
            </Header>
            <H2>TOURNOIS À VENIR</H2>
            {upcoming.length ? null : <Meta>Pas de tournoi annoncé pour le moment.</Meta>}
            {upcoming.map((t) => (
              <Card key={t.code}>
                <Meta>
                  {date(t.startsOn)} · {t.events.join(', ')}
                </Meta>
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
              </Card>
            ))}
            {past.length ? <H2>DÉJÀ JOUÉS</H2> : null}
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
  logo: { width: 96, height: 64 },
  name: { fontFamily: fonts.display, fontSize: 24, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  past: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre, paddingVertical: 4 },
})
