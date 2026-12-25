import {
  Button,
  ClubLogo,
  colors,
  fonts,
  Icon,
  TournamentCard,
  TriangleAlert,
} from '@padelja/design-system'
import type { PublicTournamentState } from '@padelja/shared'
import { type Href, Link, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useDesktop } from '@/components/WebShell'
import { api } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'

type Gone = Exclude<PublicTournamentState, { state: 'OK' }>

/**
 * Pourquoi un tournoi ne s'affiche pas, demandé seulement quand la page n'a pas pu le charger.
 * `null` tant qu'on ne sait pas, ou si le tournoi existe bien (simple erreur réseau).
 */
export function useTournamentGone(code: string | undefined, failed: boolean) {
  const [gone, setGone] = useState<Gone | null>(null)
  useEffect(() => {
    if (!code || !failed) return
    api
      .GET('/public/tournaments/{code}/state', { params: { path: { code } } })
      .then(({ data }) => setGone(data && data.state !== 'OK' ? data : null))
  }, [code, failed])
  return gone
}

/** Pages joueur J9 (code introuvable) et J10 (tournoi annulé par le club), bureau et mobile. */
export function TournamentGone({ gone }: { gone: Gone }) {
  const desktop = useDesktop()
  const [main, side] = gone.state === 'CANCELLED' ? cancelled(gone) : notFound(gone)
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.grow}>
      {gone.state === 'CANCELLED' ? <Banner desktop={desktop} /> : null}
      <View style={[styles.grow, desktop && styles.columns]}>
        <View style={[styles.main, desktop && styles.mainDesk]}>{main}</View>
        {side ? <View style={[styles.side, desktop && styles.sideDesk]}>{side}</View> : null}
      </View>
    </ScrollView>
  )
}

function Banner({ desktop }: { desktop: boolean }) {
  const tr = useT()
  return (
    <View style={[styles.banner, desktop && styles.bannerDesk]}>
      <Icon icon={TriangleAlert} size={18} color={colors.blanc} />
      <Text style={styles.bannerText}>{tr('gone.banner')}</Text>
    </View>
  )
}

function notFound(gone: Extract<Gone, { state: 'NOT_FOUND' }>) {
  return [<NotFoundMain key="main" gone={gone} />, <NotFoundSide key="side" />] as const
}

function NotFoundMain({ gone }: { gone: Extract<Gone, { state: 'NOT_FOUND' }> }) {
  const tr = useT()
  const desktop = useDesktop()
  const [code, setCode] = useState(gone.code)
  const s = gone.suggestion
  const open = (c: string) => router.push({ pathname: '/t/[code]', params: { code: c } })
  return (
    <>
      <Text style={styles.kicker}>
        {tr('gone.notFoundKicker', { code: gone.code }).toUpperCase()}
      </Text>
      <Text style={[styles.title, desktop && styles.titleDesk]}>
        {tr('gone.notFoundTitle').toUpperCase()}
      </Text>
      <Text style={styles.text}>{tr('gone.notFoundText', { code: gone.code })}</Text>
      {s ? (
        <Pressable accessibilityRole="link" onPress={() => open(s.code)} style={styles.suggest}>
          <View style={styles.grow}>
            <Text style={styles.suggestKicker}>
              {tr('gone.didYouMean', { code: s.code }).toUpperCase()}
            </Text>
            <Text style={styles.suggestTitle}>{s.name}</Text>
            <Text style={styles.suggestKicker}>
              {s.clubName} ·{' '}
              {tr.date(s.startsOn, { weekday: 'short', day: 'numeric', month: 'long' })}
            </Text>
          </View>
          {desktop ? <Text style={styles.suggestOpen}>{tr('gone.open').toUpperCase()}</Text> : null}
        </Pressable>
      ) : null}
      <View style={[styles.form, !desktop && styles.formMobile]}>
        <View style={styles.grow}>
          <Text style={styles.label}>{tr('gone.codeLabel').toUpperCase()}</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => code.trim() && open(code.trim().toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={tr('gone.codeLabel')}
            style={[styles.input, desktop && styles.inputDesk]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => code.trim() && open(code.trim().toUpperCase())}
          style={styles.searchButton}
        >
          <Text style={styles.searchText}>{tr('gone.search').toUpperCase()}</Text>
        </Pressable>
      </View>
    </>
  )
}

function NotFoundSide() {
  const tr = useT()
  const row = (title: string, hint: string, href?: Href) => {
    const content = (
      <>
        <View style={styles.grow}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.hint}>{hint}</Text>
        </View>
        {href ? <Text style={styles.arrow}>→</Text> : null}
      </>
    )
    return href ? (
      <Link key={title} href={href} asChild>
        <Pressable accessibilityRole="link" style={styles.row}>
          {content}
        </Pressable>
      </Link>
    ) : (
      <View key={title} style={styles.row}>
        {content}
      </View>
    )
  }
  return (
    <>
      <Text style={styles.h2}>{tr('gone.otherWays')}</Text>
      {row(tr('gone.byCity'), tr('gone.byCityHint'), `${SITE_URL}/tournois` as Href)}
      {row(tr('gone.mine'), tr('gone.mineHint'), '/mes-tournois')}
      {row(tr('gone.qr'), tr('gone.qrHint'))}
      <View style={styles.box}>
        <Text style={styles.boxTitle}>{tr('gone.stillNothing')}</Text>
        <Text style={styles.hint}>{tr('gone.stillNothingText')}</Text>
      </View>
    </>
  )
}

function cancelled(gone: Extract<Gone, { state: 'CANCELLED' }>) {
  return [
    <CancelledMain key="main" gone={gone} />,
    <CancelledSide key="side" gone={gone} />,
  ] as const
}

function CancelledMain({ gone }: { gone: Extract<Gone, { state: 'CANCELLED' }> }) {
  const tr = useT()
  const desktop = useDesktop()
  return (
    <>
      <View style={styles.clubLine}>
        <ClubLogo name={gone.clubName} image={gone.clubLogoUrl} size={desktop ? 64 : 52} />
        <Text style={styles.kicker}>
          {tr('ja.code2', { name: gone.clubName.toUpperCase(), code: gone.code })}
        </Text>
      </View>
      <Text style={[styles.title, desktop && styles.titleDesk]}>
        {tr('gone.cancelledTitle', { name: gone.name }).toUpperCase()}
      </Text>
      <Text style={styles.text}>
        {tr('gone.cancelledText', {
          date: tr.date(gone.cancelledAt, { day: 'numeric', month: 'long' }),
        })}
        {gone.reason ? ` ${tr('gone.reason', { reason: gone.reason })}` : ''}
      </Text>
      <View style={styles.box}>
        <Text style={styles.boxTitle}>{tr('gone.wereYouIn')}</Text>
        <Text style={styles.hint}>{tr('gone.refundText')}</Text>
      </View>
      <View style={[styles.buttons, !desktop && styles.formMobile]}>
        <Button
          label={tr('gone.contactClub')}
          onPress={() => router.push({ pathname: '/c/[id]', params: { id: gone.clubId } })}
        />
        <Button
          label={tr('gone.mine')}
          variant="contour"
          onPress={() => router.push('/mes-tournois')}
        />
      </View>
    </>
  )
}

function CancelledSide({ gone }: { gone: Extract<Gone, { state: 'CANCELLED' }> }) {
  const tr = useT()
  return (
    <>
      <Text style={styles.h2}>{tr('gone.otherTournaments')}</Text>
      {gone.others.length ? null : <Text style={styles.hint}>{tr('gone.noOther')}</Text>}
      {gone.others.map(({ tournament: o, events }) => {
        const d = new Date(`${o.startsOn}T12:00:00`)
        return (
          <TournamentCard
            key={o.code}
            day={String(d.getDate())}
            month={tr.date(o.startsOn, { month: 'short' })}
            title={o.name}
            club={o.clubName}
            events={events.map((e) => tr.label(e.label)).join(' · ')}
            places={tr('gone.places', { n: events.reduce((n, e) => n + e.freeSpots, 0) })}
            onPress={() => router.push({ pathname: '/t/[code]', params: { code: o.code } })}
          />
        )
      })}
      <Link href={`${SITE_URL}/tournois` as Href} style={styles.more}>
        {tr('gone.allNear')}
      </Link>
    </>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  columns: { flexDirection: 'row' },
  main: { padding: 20, paddingTop: 28, gap: 18 },
  mainDesk: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    padding: 56,
    paddingTop: 64,
    gap: 24,
    borderRightWidth: 1.5,
    borderColor: colors.encre,
  },
  side: { padding: 20, gap: 14 },
  sideDesk: { width: 520, paddingVertical: 48, paddingHorizontal: 40 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.alerte,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  bannerDesk: { paddingVertical: 16, paddingHorizontal: 32 },
  bannerText: { flex: 1, fontFamily: fonts.monoBold, fontSize: 15, color: colors.blanc },
  kicker: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
  title: { fontFamily: fonts.display, fontSize: 52, lineHeight: 60, color: colors.encre },
  titleDesk: { fontSize: 104, lineHeight: 118, maxWidth: 900 },
  text: {
    fontFamily: fonts.monoMedium,
    fontSize: 17,
    lineHeight: 26,
    color: colors.encre,
    maxWidth: 760,
  },
  suggest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    backgroundColor: colors.piste,
    maxWidth: 760,
  },
  suggestKicker: { fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 18, color: colors.blanc },
  suggestTitle: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 30,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  suggestOpen: { fontFamily: fonts.display, fontSize: 20, color: colors.blanc },
  form: { flexDirection: 'row', alignItems: 'flex-end', maxWidth: 560 },
  formMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  label: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte, marginBottom: 8 },
  input: {
    height: 62,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    paddingHorizontal: 16,
    fontFamily: fonts.display,
    fontSize: 32,
    letterSpacing: 2.5,
    color: colors.encre,
  },
  inputDesk: { borderRightWidth: 0 },
  searchButton: {
    height: 62,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.encre,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  searchText: { fontFamily: fonts.display, fontSize: 20, color: colors.blanc },
  h2: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  rowTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  hint: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
  arrow: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.encre },
  box: {
    backgroundColor: colors.blanc,
    borderWidth: 1.5,
    borderColor: colors.encre,
    padding: 16,
    gap: 6,
    maxWidth: 760,
  },
  boxTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  clubLine: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  buttons: { flexDirection: 'row', gap: 12 },
  more: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre, marginTop: 8 },
})
