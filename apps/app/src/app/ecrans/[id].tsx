import {
  Button,
  Checkbox,
  ClubLogo,
  colors,
  ErrorText,
  Field,
  fonts,
  H2,
  Header,
  Kicker,
  Meta,
  rules,
  Title,
} from '@padelja/design-system'
import { type MyClub, TV_VIEW_LABELS, TV_VIEWS, type TvConfig } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { createElement, useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DeskButton, desk } from '@/components/Desk'
import { SponsorAudience } from '@/components/SponsorAudience'
import {
  DeskBody,
  deskScreen,
  PageHeader,
  useDesktop,
  useTournamentDetail,
} from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

type View_ = (typeof TV_VIEWS)[number]
type Channel = TvConfig['channels'][number]
type Sponsor = TvConfig['sponsors'][number]

/** Écrans TV du club (PJA-71, Club Pro) : jusqu'à 8 canaux, chacun avec ses vues, et les sponsors en rotation. */
export default function ScreensScreen() {
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId?: string }>()
  const desktop = useDesktop()
  const tournament = useTournamentDetail(desktop ? tournamentId : undefined)
  const [club, setClub] = useState<MyClub | null>(null)
  const [frame, setFrame] = useState(480)
  useEffect(() => {
    if (desktop)
      api.GET('/clubs').then(({ data }) => setClub(data?.find((c) => c.id === id) ?? null))
  }, [desktop, id])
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

  if (desktop) {
    const tv = tournament ? `/tv/${tournament.code}` : null
    const first = channels[0]
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`Logo, couleur, écrans TV et sponsors${tournament ? ` · ${tournament.name}` : ''}`}
          title="Personnaliser"
        />
        <View style={desk.columns}>
          <ScrollView style={styles.col} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>Identité</Text>
            {club ? (
              <View style={styles.identity}>
                <ClubLogo
                  name={club.name}
                  image={club.logoUrl}
                  color={club.color}
                  size={64}
                  round
                />
                <View style={styles.shrink}>
                  <Text style={desk.pair}>{club.name}</Text>
                  <View style={styles.colorRow}>
                    <View style={[styles.dot, { backgroundColor: club.color ?? colors.piste }]} />
                    <Text style={desk.body}>{club.color ?? 'Bleu Padel JA'}</Text>
                  </View>
                </View>
              </View>
            ) : null}
            <Text style={desk.body}>
              Le logo et la couleur du club s’affichent en haut de chaque écran, sur la page
              publique et dans les convocations.
            </Text>
            <View style={styles.start}>
              <DeskButton
                label="Modifier l’identité"
                tone="contour"
                onPress={() => router.push('/club?vue=identite')}
              />
            </View>
          </ScrollView>
          <ScrollView style={styles.col} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>Écran TV</Text>
            {error ? <ErrorText>{error}</ErrorText> : null}
            {pro === false ? (
              <Text style={desk.body}>
                En offre de base, le tournoi a son écran {tv ?? '/tv/CODE'} : pistes, matchs à
                suivre et classements, en rotation. Plusieurs écrans, rotation au choix et sponsors
                viennent avec l’abonnement Club Pro.
              </Text>
            ) : null}
            {pro && first ? (
              <>
                <Text style={desk.label}>Vues en rotation · {first.name}</Text>
                {TV_VIEWS.map((v) => (
                  <View key={v} style={styles.viewRow}>
                    <Checkbox
                      checked={first.views.includes(v)}
                      onChange={() => toggle(0, v)}
                      label={TV_VIEW_LABELS[v]}
                    />
                  </View>
                ))}
                <Field
                  label="Durée de chaque vue (s)"
                  value={String(first.rotateSec)}
                  keyboardType="number-pad"
                  onChangeText={(v) => setChannel(0, { rotateSec: Number(v) || 0 })}
                />
                <Text style={[desk.label, styles.gapTop]}>Sponsors</Text>
                {sponsors.map((x, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
                  <View key={i} style={styles.sponsor}>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {x.name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase() || '?'}
                      </Text>
                    </View>
                    <Text style={[desk.pair, styles.grow]} numberOfLines={2}>
                      {x.name || 'Sans nom'}
                    </Text>
                    <Text
                      style={[desk.label, styles.link]}
                      onPress={() => setSponsors(sponsors.filter((_, j) => j !== i))}
                    >
                      Retirer
                    </Text>
                  </View>
                ))}
                <Text style={desk.body}>
                  Pour ajouter un sponsor ou un autre écran, ouvrez la page complète des écrans du
                  club.
                </Text>
              </>
            ) : null}
            {message ? <Text style={desk.body}>{message}</Text> : null}
          </ScrollView>
          <View style={[desk.side, styles.preview]}>
            <Text style={desk.h2}>Aperçu en direct</Text>
            {tv && Platform.OS === 'web' ? (
              <View style={styles.frame} onLayout={(e) => setFrame(e.nativeEvent.layout.width)}>
                {/* L'écran TV s'adapte à la taille de sa fenêtre : rendu en 1280 × 720 puis réduit */}
                {createElement('iframe', {
                  src: tv,
                  title: 'Aperçu de l’écran TV',
                  style: {
                    width: 1280,
                    height: 720,
                    flexShrink: 0,
                    border: 0,
                    transform: `scale(${frame / 1280})`,
                    transformOrigin: '0 0',
                  },
                })}
              </View>
            ) : (
              <Text style={desk.body}>Ouvrez un tournoi pour voir son écran.</Text>
            )}
            <Text style={desk.body}>L’écran se met à jour tout seul après l’enregistrement.</Text>
            <View style={styles.grow} />
            <View style={styles.actions}>
              {tv && Platform.OS === 'web' ? (
                <View style={styles.grow}>
                  <DeskButton
                    label="Ouvrir sur la TV"
                    tone="contour"
                    onPress={() => window.open(tv, '_blank')}
                  />
                </View>
              ) : null}
              {pro ? (
                <View style={styles.grow}>
                  <DeskButton label="Enregistrer" onPress={save} />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>
            CLUB PRO · {channels.length} / 8 CANAUX
          </Kicker>
          <Title style={desktop && deskScreen.title}>Écrans TV</Title>
        </Header>
        <DeskBody desktop={desktop}>
          {error ? <ErrorText>{error}</ErrorText> : null}
          {pro === false ? (
            <Meta>
              Plusieurs écrans, sponsors et couleurs du club sont réservés à l'abonnement Club Pro.
              En offre de base, chaque tournoi garde son écran /tv/CODE (pistes, à suivre,
              classements).
            </Meta>
          ) : null}
          {pro ? (
            <>
              <Meta>
                Sur chaque TV, ouvrez /tv/CODE?canal=identifiant (CODE = code du tournoi du jour).
                Le logo et la couleur du club s'affichent en haut de l'écran.
              </Meta>
              <H2>CANAUX</H2>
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

              <H2>SPONSORS</H2>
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
              {message ? <Meta>{message}</Meta> : null}
              <SponsorAudience clubId={id} />
            </>
          ) : null}
          <Button
            label="Retour au club"
            variant="discret"
            onPress={() => router.replace('/club')}
          />
        </DeskBody>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 900, width: '100%', alignSelf: 'center' },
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
  shrink: { flex: 1, minWidth: 0, gap: 4 },
  col: { flex: 1, borderRightWidth: 1.5, borderColor: colors.encre },
  colContent: { padding: 32, gap: 14 },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 20, height: 20, borderWidth: 1.5, borderColor: colors.encre },
  start: { alignItems: 'flex-start' },
  viewRow: { borderBottomWidth: 1.5, borderColor: colors.encre, paddingVertical: 6 },
  gapTop: { marginTop: 12 },
  sponsor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  badge: {
    width: 44,
    height: 44,
    backgroundColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.display, fontSize: 20, color: colors.blanc },
  link: { textDecorationLine: 'underline' },
  preview: { width: 560, backgroundColor: colors.grisFond },
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderWidth: 6,
    borderColor: colors.encre,
    overflow: 'hidden',
    backgroundColor: colors.encre,
  },
  actions: { flexDirection: 'row', gap: 12 },
})
