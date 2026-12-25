import {
  Button,
  Choices,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  ResultRow,
  rules,
  Title,
  useToast,
} from '@padelja/design-system'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Image, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { desk } from '@/components/Desk'
import { PublicBand, usePublicLive } from '@/components/PublicBand'
import { TournamentGone, useTournamentGone } from '@/components/TournamentGone'
import { useDesktop } from '@/components/WebShell'
import { API_URL } from '@/lib/auth'
import { tr, useT, withLang } from '@/lib/i18n'

/** Visuel podium à partager (PJA-76) : carré pour les publications, story pour Instagram et WhatsApp. */
export default function PodiumScreen() {
  const t = useT()
  const { code, event } = useLocalSearchParams<{ code: string; event?: string }>()
  const [format, setFormat] = useState<'square' | 'story'>('square')
  const [message, setMessage] = useState<string | null>(null)
  const toast = useToast()
  const [eventId, setEventId] = useState<string | null>(null)
  const desktop = useDesktop()
  const { view, error } = usePublicLive(desktop ? code : undefined)
  const gone = useTournamentGone(code, desktop ? !view && !!error : true)
  const url = withLang(
    `${API_URL}/public/tournaments/${code}/podium.png?format=${format}${event ? `&event=${event}` : ''}`,
  )
  const fileName = `podium-${code}-${format}.png`

  async function share() {
    if (Platform.OS !== 'web') return Share.share({ url, message: url })
    const res = await fetch(url)
    if (!res.ok) return setMessage(t('podium.soon'))
    const file = new File([await res.blob()], fileName, { type: 'image/png' })
    // Partage natif du navigateur (mobile) avec l'image jointe, sinon téléchargement
    if (navigator.canShare?.({ files: [file] }))
      await navigator.share({ files: [file], title: t('podium.title') })
    else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = fileName
      a.click()
      toast.success(t('podium.downloaded'))
    }
  }

  if (gone) return <TournamentGone gone={gone} />
  if (desktop && view) {
    const ranked = view.events.filter((e) => e.draw?.places.length)
    const current = ranked.find((e) => e.id === (eventId ?? event)) ?? ranked[0]
    const places = [...(current?.draw?.places ?? [])].sort((a, b) => a.place - b.place)
    const top = (n: number) => places.find((p) => p.place === n)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        <PublicBand view={view} tab="results" />
        <View style={desk.columns}>
          <View style={[desk.main, styles.deskMain]}>
            <View style={styles.deskHead}>
              <Title style={styles.grow}>
                {t('podium.title')} {t.label(current?.label ?? '')}
              </Title>
              {ranked.length > 1 ? (
                <Choices
                  options={ranked.map((e) => ({ value: e.id, label: t.label(e.label) }))}
                  value={current?.id ?? null}
                  onChange={setEventId}
                />
              ) : null}
            </View>
            {places.length ? (
              <View style={styles.podium}>
                {[2, 1, 3].map((n) => (
                  <View key={n} style={styles.step}>
                    <Text style={styles.stepTeam}>{top(n)?.label ?? '—'}</Text>
                    <View style={[styles.block, STEP[n]]}>
                      <Text style={[styles.blockRank, n === 3 && styles.blockRankDark]}>{n}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <Meta>{t('podium.soon')}</Meta>
            )}
            <View style={styles.deskActions}>
              <Button label={t('podium.share')} onPress={share} />
              <Button
                label={t('podium.story')}
                variant="contour"
                onPress={() => setFormat(format === 'story' ? 'square' : 'story')}
              />
            </View>
            {message && places.length ? <Meta>{message}</Meta> : null}
          </View>
          <View style={desk.side}>
            <Text style={desk.h2}>{t('podium.full')}</Text>
            {places.map((p) => (
              <ResultRow key={p.teamId} mark={String(p.place)} win={p.place <= 3} title={p.label} />
            ))}
          </View>
        </View>
      </ScrollView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tr('podium.instagramWhatsappFacebook')}</Kicker>
          <Title>{t('podium.toShare')}</Title>
        </Header>
        <Choices
          options={[
            { value: 'square', label: t('podium.square') },
            { value: 'story', label: tr('podium.story10801920') },
          ]}
          value={format}
          onChange={setFormat}
        />
        <Image
          source={{ uri: url }}
          style={[styles.preview, { aspectRatio: format === 'story' ? 1080 / 1920 : 1 }]}
          resizeMode="contain"
          onError={() => setMessage(t('podium.soon'))}
        />
        {message ? <Meta>{message}</Meta> : null}
        <Button label={t('podium.shareImage')} onPress={share} />
        <Meta>{t('podium.privacy')}</Meta>
      </ScrollView>
    </SafeAreaView>
  )
}

const STEP: Record<number, object> = {
  1: { height: 270, backgroundColor: colors.piste },
  2: { height: 190, backgroundColor: colors.encre },
  3: { height: 130, backgroundColor: colors.blanc },
}

const styles = StyleSheet.create({
  deskPage: { flexGrow: 1 },
  deskMain: { padding: 40, gap: 24 },
  deskHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  grow: { flex: 1 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginTop: 40 },
  step: { flex: 1, gap: 12, alignItems: 'center' },
  stepTeam: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  block: { alignSelf: 'stretch', alignItems: 'center', paddingTop: 16 },
  blockRank: { fontFamily: fonts.display, fontSize: 80, lineHeight: 84, color: colors.blanc },
  blockRankDark: { color: colors.encre },
  deskActions: { flexDirection: 'row', gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  preview: { width: '100%', borderWidth: rules.ligne, borderColor: colors.encre },
})
