import {
  Button,
  Check,
  Checkbox,
  ChevronDown,
  ChevronUp,
  ClubLogo,
  colors,
  Field,
  fonts,
  Icon,
  IconButton,
  Meta,
  rules,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import { type MyClub, TV_VIEW_LABELS, TV_VIEWS, type TvConfig } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { createElement, useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { DeskButton, desk } from '@/components/Desk'
import { SponsorAudience } from '@/components/SponsorAudience'
import { ToolPage } from '@/components/ToolPage'
import { PageHeader, useDesktop, useTournamentDetail } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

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
  const [, setError] = useToastError()
  const [, setMessage] = useToastSuccess()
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
    setMessage(tr('ecrans.ecransEnregistresChaqueTv'))
  }

  const setChannel = (i: number, patch: Partial<Channel>) =>
    setChannels(channels.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const toggle = (i: number, v: View_) => {
    const c = channels[i]
    if (!c) return
    setChannel(i, { views: c.views.includes(v) ? c.views.filter((x) => x !== v) : [...c.views, v] })
  }

  // Depuis un tournoi : personnalisation du tournoi (identité, vues de son écran, aperçu)
  if (desktop && tournamentId) {
    const tv = tournament ? `/tv/${tournament.code}` : null
    const first = channels[0]
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('ecrans.logoCouleurEcransTv', {
            name: tournament ? ` · ${tournament.name}` : '',
          })}
          title={tr('ecrans.personnaliser')}
        />
        <View style={desk.columns}>
          <ScrollView style={styles.col} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>{tr('ja.identite')}</Text>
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
                    <Text style={desk.body}>{club.color ?? tr('ecrans.bleuPadelJa')}</Text>
                  </View>
                </View>
              </View>
            ) : null}
            <Text style={desk.body}>{tr('ecrans.logoCouleurClubAffichent')}</Text>
            <View style={styles.start}>
              <DeskButton
                label={tr('ecrans.modifierIdentite')}
                tone="contour"
                onPress={() => router.push('/club?vue=identite')}
              />
            </View>
          </ScrollView>
          <ScrollView style={styles.col} contentContainerStyle={styles.colContent}>
            <Text style={desk.h2}>{tr('ja.ecranTv')}</Text>
            {pro === false ? (
              <Text style={desk.body}>
                {tr('ecrans.offreBaseTournoiSon', { code: tv ?? '/tv/CODE' })}
              </Text>
            ) : null}
            {pro && first ? (
              <>
                <Text style={desk.label}>{tr('ecrans.vuesRotation', { name: first.name })}</Text>
                {TV_VIEWS.map((v) => (
                  <View key={v} style={styles.viewRow}>
                    <Checkbox
                      checked={first.views.includes(v)}
                      onChange={() => toggle(0, v)}
                      label={tr.label(TV_VIEW_LABELS[v])}
                    />
                  </View>
                ))}
                <Field
                  label={tr('ecrans.dureeChaqueVue')}
                  value={String(first.rotateSec)}
                  keyboardType="number-pad"
                  onChangeText={(v) => setChannel(0, { rotateSec: Number(v) || 0 })}
                />
                <Text style={[desk.label, styles.gapTop]}>{tr('ecrans.sponsors')}</Text>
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
                      {x.name || tr('ecrans.sansNom')}
                    </Text>
                    <Text
                      style={[desk.label, styles.link]}
                      onPress={() => setSponsors(sponsors.filter((_, j) => j !== i))}
                    >
                      {tr('ja.retirer')}
                    </Text>
                  </View>
                ))}
                <Text style={desk.body}>{tr('ecrans.pourAjouterSponsorOu')}</Text>
              </>
            ) : null}
          </ScrollView>
          <View style={[desk.side, styles.preview]}>
            <Text style={desk.h2}>{tr('ecrans.apercuDirect')}</Text>
            {tv && Platform.OS === 'web' ? (
              <View style={styles.frame} onLayout={(e) => setFrame(e.nativeEvent.layout.width)}>
                {/* L'écran TV s'adapte à la taille de sa fenêtre : rendu en 1280 × 720 puis réduit */}
                {createElement('iframe', {
                  src: tv,
                  title: tr('ecrans.apercuEcranTv'),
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
              <Text style={desk.body}>{tr('ecrans.ouvrezTournoiPourVoir')}</Text>
            )}
            <Text style={desk.body}>{tr('ecrans.ecranSeMetJour')}</Text>
            <View style={styles.grow} />
            <View style={styles.actions}>
              {tv && Platform.OS === 'web' ? (
                <View style={styles.grow}>
                  <DeskButton
                    label={tr('ecrans.ouvrirSurTv')}
                    tone="contour"
                    onPress={() => window.open(tv, '_blank')}
                  />
                </View>
              ) : null}
              {pro ? (
                <View style={styles.grow}>
                  <DeskButton label={tr('common.save')} onPress={save} />
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    )
  }

  const setSponsor = (i: number, patch: Partial<(typeof sponsors)[number]>) =>
    setSponsors(sponsors.map((y, j) => (j === i ? { ...y, ...patch } : y)))
  const moveSponsor = (i: number, to: number) => {
    const x = sponsors[i]
    if (!x || to < 0 || to >= sponsors.length) return
    const rest = sponsors.filter((_, j) => j !== i)
    setSponsors([...rest.slice(0, to), x, ...rest.slice(to)])
  }

  const channelsBlock = (
    <View style={styles.block}>
      <View style={styles.between}>
        <Text style={styles.h2}>{tr('ecrans.canaux')}</Text>
        {channels.length < 8 ? (
          <Text
            style={styles.action}
            accessibilityRole="button"
            onPress={() =>
              setChannels([
                ...channels,
                {
                  id: `ecran-${channels.length + 1}`,
                  name: tr('ecrans.ecran', { n: channels.length + 1 }),
                  views: ['COURTS', 'NEXT'],
                  rotateSec: 15,
                },
              ])
            }
          >
            {tr('ecrans.ajouterCanalSur8', { n: channels.length })}
          </Text>
        ) : null}
      </View>
      <Meta>{tr('ecrans.surChaqueTvOuvre')}</Meta>
      {channels.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: identifiant modifiable sur place
        <View key={i} style={styles.card}>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label={tr('player.lastName')}
                value={c.name}
                onChangeText={(v) => setChannel(i, { name: v })}
              />
            </View>
            <View style={styles.grow}>
              <Field
                label={tr('ecrans.identifiantDansAdresse')}
                value={c.id}
                autoCapitalize="none"
                onChangeText={(v) => setChannel(i, { id: v.toLowerCase() })}
              />
            </View>
            <View style={styles.small}>
              <Field
                label={tr('ecrans.chaqueVue')}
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
                {c.views.includes(v) ? (
                  <Icon icon={Check} size={14} color={colors.blanc} strokeWidth={2.75} />
                ) : null}
                <Text style={[styles.chipText, c.views.includes(v) && styles.chipTextOn]}>
                  {tr.label(TV_VIEW_LABELS[v])}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text
            style={[styles.action, styles.danger]}
            accessibilityRole="button"
            onPress={() => setChannels(channels.filter((_, j) => j !== i))}
          >
            {tr('ecrans.retirerCeCanal')}
          </Text>
        </View>
      ))}
    </View>
  )

  const sponsorsBlock = (
    <View style={styles.block}>
      <View style={styles.between}>
        <Text style={styles.h2}>{tr('ecrans.sponsors')}</Text>
        <Text
          style={styles.action}
          accessibilityRole="button"
          onPress={() =>
            setSponsors([...sponsors, { name: '', logoUrl: 'https://', seconds: '8' }])
          }
        >
          {tr('ecrans.ajouter')}
        </Text>
      </View>
      <Meta>{tr('ecrans.affichesDansCetOrdre')}</Meta>
      {sponsors.map((x, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lignes éditées sur place
        <View key={i} style={styles.sponsorCard}>
          <View style={styles.inline}>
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
            <View style={styles.grow}>
              <Field
                label={tr('player.lastName')}
                value={x.name}
                onChangeText={(v) => setSponsor(i, { name: v })}
              />
            </View>
            <View style={styles.tiny}>
              <Field
                label={tr('ecrans.duree')}
                value={x.seconds}
                keyboardType="number-pad"
                onChangeText={(v) => setSponsor(i, { seconds: v })}
              />
            </View>
          </View>
          <Field
            label={tr('ecrans.logoAdresseHttps')}
            value={x.logoUrl}
            autoCapitalize="none"
            onChangeText={(v) => setSponsor(i, { logoUrl: v })}
          />
          <Field
            label={tr('ecrans.siteHttpsClicsComptes')}
            value={x.url ?? ''}
            autoCapitalize="none"
            onChangeText={(v) => setSponsor(i, { url: v })}
          />
          <View style={styles.inline}>
            <IconButton
              icon={ChevronUp}
              label={tr('ecrans.monter')}
              onPress={() => moveSponsor(i, i - 1)}
              disabled={i === 0}
            />
            <IconButton
              icon={ChevronDown}
              label={tr('ecrans.descendre')}
              onPress={() => moveSponsor(i, i + 1)}
              disabled={i === sponsors.length - 1}
            />
            <Button
              label={tr('ja.retirer')}
              variant="discret"
              onPress={() => setSponsors(sponsors.filter((_, j) => j !== i))}
            />
          </View>
        </View>
      ))}
      <SponsorAudience clubId={id} />
    </View>
  )

  return (
    <ToolPage
      back={{ label: tr('profile.club'), onPress: () => router.push('/club') }}
      kicker={
        pro
          ? tr('ecrans.clubPro', {
              channels: tr.n('ecrans.canal', channels.length),
              text: tr.n('ecrans.sponsor', sponsors.length),
            })
          : tr('ja.clubPro')
      }
      title={tr('ja.ecransTv')}
      actions={pro ? <Button label={tr('common.save')} onPress={save} /> : undefined}
    >
      {pro === false ? (
        <View style={[styles.locked, desktop && styles.lockedDesk]}>
          <Text style={styles.h2}>{tr('ecrans.reserveClubPro')}</Text>
          <Text style={styles.text}>{tr('ecrans.plusieursEcransRotationChoix')}</Text>
          <View style={styles.start}>
            <Button
              label={tr('ecrans.voirClubPro')}
              arrow
              onPress={() => router.push('/abonnement')}
            />
          </View>
        </View>
      ) : null}
      {pro ? (
        desktop ? (
          <View style={styles.columns}>
            <ScrollView style={styles.grow}>{channelsBlock}</ScrollView>
            <ScrollView style={styles.sideCol}>{sponsorsBlock}</ScrollView>
          </View>
        ) : (
          <>
            {channelsBlock}
            {sponsorsBlock}
            <Button label={tr('common.save')} onPress={save} />
          </>
        )
      ) : null}
    </ToolPage>
  )
}

const styles = StyleSheet.create({
  block: { padding: 24, gap: 12 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  h2: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.encre },
  action: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  danger: { color: colors.alerte },
  text: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 21, color: colors.encre },
  columns: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sideCol: { width: 420, flexGrow: 0, borderLeftWidth: rules.ligne, borderColor: colors.encre },
  sponsorCard: {
    gap: 8,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  tiny: { width: 90 },
  locked: {
    gap: 12,
    padding: 20,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.encre,
  },
  lockedDesk: { margin: 32, maxWidth: 720 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 900, width: '100%', alignSelf: 'center' },
  card: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 14,
    gap: 10,
  },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1, minWidth: 160 },
  wide: { flex: 2, minWidth: 220 },
  small: { width: 110 },
  chip: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
