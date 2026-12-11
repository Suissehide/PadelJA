import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import { TV_VIEW_LABELS, TV_VIEWS, type TvConfig } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { SponsorAudience } from '@/components/SponsorAudience'
import { api, errorMessage } from '@/lib/api'

type View_ = (typeof TV_VIEWS)[number]
type Channel = TvConfig['channels'][number]
type Sponsor = TvConfig['sponsors'][number]

/** Écrans TV du club (PJA-71, Club Pro) : jusqu'à 8 canaux, chacun avec ses vues, et les sponsors en rotation. */
export default function ScreensScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [pro, setPro] = useState<boolean | null>(null)
  const [channels, setChannels] = useState<Channel[]>([])
  const [sponsors, setSponsors] = useState<(Omit<Sponsor, 'seconds'> & { seconds: string })[]>([])
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const params = { params: { path: { clubId: id } } }

  const load = useCallback(async () => {
    const res = await api.GET('/clubs/{clubId}/tv', { params: { path: { clubId: id } } })
    if (!res.data) return setError(errorMessage(res.error))
    setPro(res.data.pro)
    setChannels(res.data.config.channels)
    setSponsors(res.data.config.sponsors.map((x) => ({ ...x, seconds: String(x.seconds) })))
  }, [id])
  useEffect(() => {
    load()
  }, [load])

  async function save() {
    const res = await api.PUT('/clubs/{clubId}/tv', {
      ...params,
      body: {
        channels,
        sponsors: sponsors.map((x) => ({
          ...x,
          url: x.url?.trim() || undefined,
          seconds: Number(x.seconds) || 8,
        })),
      },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setMessage('Écrans enregistrés : chaque TV se met à jour toute seule.')
  }

  const setChannel = (i: number, patch: Partial<Channel>) =>
    setChannels(channels.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const toggle = (i: number, v: View_) => {
    const c = channels[i]
    if (!c) return
    setChannel(i, { views: c.views.includes(v) ? c.views.filter((x) => x !== v) : [...c.views, v] })
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>CLUB PRO · {channels.length} / 8 CANAUX</Text>
          <Text style={styles.title}>Écrans TV</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {pro === false ? (
          <Text style={styles.meta}>
            Plusieurs écrans, sponsors et couleurs du club sont réservés à l'abonnement Club Pro. En
            offre de base, chaque tournoi garde son écran /tv/CODE (pistes, à suivre, classements).
          </Text>
        ) : null}
        {pro ? (
          <>
            <Text style={styles.meta}>
              Sur chaque TV, ouvrez /tv/CODE?canal=identifiant (CODE = code du tournoi du jour). Le
              logo et la couleur du club s'affichent en haut de l'écran.
            </Text>
            <Text style={styles.h2}>CANAUX</Text>
            {channels.map((c, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: identifiant modifiable sur place
              <View key={i} style={styles.card}>
                <View style={styles.inline}>
                  <View style={styles.grow}>
                    <Field
                      label="Nom"
                      value={c.name}
                      onChangeText={(v) => setChannel(i, { name: v })}
                    />
                  </View>
                  <View style={styles.grow}>
                    <Field
                      label="Identifiant (dans l'URL)"
                      value={c.id}
                      autoCapitalize="none"
                      onChangeText={(v) => setChannel(i, { id: v.toLowerCase() })}
                    />
                  </View>
                  <View style={styles.small}>
                    <Field
                      label="Rotation (s)"
                      value={String(c.rotateSec)}
                      keyboardType="number-pad"
                      onChangeText={(v) => setChannel(i, { rotateSec: Number(v) || 0 })}
                    />
                  </View>
                </View>
                <View style={styles.inline}>
                  {TV_VIEWS.map((v) => (
                    <Pressable
                      key={v}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: c.views.includes(v) }}
                      onPress={() => toggle(i, v)}
                      style={[styles.chip, c.views.includes(v) && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, c.views.includes(v) && styles.chipTextOn]}>
                        {TV_VIEW_LABELS[v]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Button
                  label="Retirer ce canal"
                  variant="discret"
                  onPress={() => setChannels(channels.filter((_, j) => j !== i))}
                />
              </View>
            ))}
            {channels.length < 8 ? (
              <Button
                label="+ canal"
                variant="contour"
                onPress={() =>
                  setChannels([
                    ...channels,
                    {
                      id: `ecran-${channels.length + 1}`,
                      name: `Écran ${channels.length + 1}`,
                      views: ['COURTS', 'NEXT'],
                      rotateSec: 15,
                    },
                  ])
                }
              />
            ) : null}

            <Text style={styles.h2}>SPONSORS</Text>
            {sponsors.map((x, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
              <View key={i} style={styles.inline}>
                <View style={styles.grow}>
                  <Field
                    label="Nom"
                    value={x.name}
                    onChangeText={(v) =>
                      setSponsors(sponsors.map((y, j) => (j === i ? { ...y, name: v } : y)))
                    }
                  />
                </View>
                <View style={styles.wide}>
                  <Field
                    label="Logo (URL https)"
                    value={x.logoUrl}
                    autoCapitalize="none"
                    onChangeText={(v) =>
                      setSponsors(sponsors.map((y, j) => (j === i ? { ...y, logoUrl: v } : y)))
                    }
                  />
                </View>
                <View style={styles.wide}>
                  <Field
                    label="Site (https, clics comptés)"
                    value={x.url ?? ''}
                    autoCapitalize="none"
                    onChangeText={(v) =>
                      setSponsors(sponsors.map((y, j) => (j === i ? { ...y, url: v } : y)))
                    }
                  />
                </View>
                <View style={styles.small}>
                  <Field
                    label="Durée (s)"
                    value={x.seconds}
                    keyboardType="number-pad"
                    onChangeText={(v) =>
                      setSponsors(sponsors.map((y, j) => (j === i ? { ...y, seconds: v } : y)))
                    }
                  />
                </View>
                <Button
                  label="↑"
                  variant="discret"
                  onPress={() =>
                    i > 0 &&
                    setSponsors([
                      ...sponsors.slice(0, i - 1),
                      x,
                      sponsors[i - 1] as typeof x,
                      ...sponsors.slice(i + 1),
                    ])
                  }
                />
                <Button
                  label="Retirer"
                  variant="discret"
                  onPress={() => setSponsors(sponsors.filter((_, j) => j !== i))}
                />
              </View>
            ))}
            <Button
              label="+ sponsor"
              variant="contour"
              onPress={() =>
                setSponsors([...sponsors, { name: '', logoUrl: 'https://', seconds: '8' }])
              }
            />
            <Button label="Enregistrer" onPress={save} />
            {message ? <Text style={styles.meta}>{message}</Text> : null}
            <SponsorAudience clubId={id} />
          </>
        ) : null}
        <Button label="Retour au club" variant="discret" onPress={() => router.replace('/club')} />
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
  card: { borderWidth: rules.ligne, borderColor: colors.encre, padding: 12, gap: 8 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1, minWidth: 160 },
  wide: { flex: 2, minWidth: 220 },
  small: { width: 110 },
  chip: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipOn: { backgroundColor: colors.encre },
  chipText: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.encre },
  chipTextOn: { color: colors.papier },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
