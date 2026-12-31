import {
  Button,
  colors,
  fonts,
  Header,
  Kicker,
  Meta,
  NextMatchCard,
  PaymentRow,
  type PaymentState,
  ResultRow,
  Title,
  TournamentCard,
  useToastError,
} from '@padelja/design-system'
import type { MessageKey, MyPayments, MyPlayerProfile, MyTournaments } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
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
import { ManageRegistrationPanel } from '@/components/ManageRegistration'
import { PaySharePanel } from '@/components/PayShare'
import { licenceLabel } from '@/components/PlayerPicker'
import { PlayerStats } from '@/components/PlayerStats'
import { PlayerWelcome } from '@/components/PlayerWelcome'
import { DeskBody, deskScreen, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { hourMinute, type T, useT, withLang } from '@/lib/i18n'
import { useAccount } from '@/lib/space'

/** Mon partenaire (pas moi) : l'autre part de la paire, sinon l'autre nom de « A / B ». */
const partnerOf = (t: { pair: string; shares: { player: string; mine: boolean }[] }) => {
  const mine = t.shares.find((s) => s.mine)?.player
  const other = t.shares.find((s) => !s.mine)?.player
  if (other) return other
  const names = t.pair.split(' / ')
  return names.length > 1 ? (names.find((n) => n !== mine) ?? null) : null
}
/** « Inscrit, avec Hugo Martin », « Liste d'attente, avec … », « Inscrit, en attente de partenaire ». */
const statusLine = (
  tr: T,
  t: Parameters<typeof partnerOf>[0] & { status: string; cancelled?: boolean },
) => {
  if (t.cancelled) return tr('cancelled.entry')
  const status = tr(`mine.status.${t.status}` as MessageKey)
  const partner = t.status === 'SOLO' ? null : partnerOf(t)
  return partner ? tr('mine.with', { status, name: partner }) : status
}
const STATE: Record<string, PaymentState> = {
  SUCCEEDED: 'paye',
  REFUNDED: 'rembourse',
  PARTIALLY_REFUNDED: 'partiel',
  DISPUTED: 'litige',
  DISPUTE_LOST: 'litige',
  CANCELLED: 'echec',
}

type Row = MyTournaments['tournaments'][number]

/** Ce qui reste à faire sur une inscription à venir : payer sa part (ou celle du partenaire), la gérer. */
function Actions({
  t,
  onManage,
  onPay,
}: {
  t: Row
  onManage: (token: string) => void
  onPay: (payToken: string) => void
}) {
  const tr = useT()
  if (!t.upcoming) return null
  const mine = t.shares.find((s) => s.mine)
  const others = t.shares.filter((s) => !s.mine && s.remainingCents > 0)
  return (
    <View style={styles.actions}>
      {others.map((s) => (
        <Meta key={s.payToken}>
          {tr('mine.shareDue', { name: s.player, amount: tr.money(s.remainingCents) })}
        </Meta>
      ))}
      <View style={styles.inline}>
        {t.postponeToken ? (
          <Button label={tr('postponed.answer')} onPress={() => onPay(t.postponeToken as string)} />
        ) : null}
        {mine && mine.remainingCents > 0 ? (
          <Button
            label={tr('mine.payMine', { amount: tr.money(mine.remainingCents) })}
            onPress={() => onPay(mine.payToken)}
          />
        ) : null}
        {!mine?.remainingCents && others[0] ? (
          <Button
            label={tr('mine.payRest')}
            variant="contour"
            onPress={() => onPay(others[0]?.payToken as string)}
          />
        ) : null}
        {t.manageToken ? (
          <Button
            label={tr('reg.manage')}
            variant="contour"
            onPress={() => onManage(t.manageToken as string)}
          />
        ) : null}
      </View>
    </View>
  )
}

/** Historique des paiements : parts réglées en ligne ou sur place, remboursements. */
function Payments({ list, compact }: { list: MyPayments; compact?: boolean }) {
  const tr = useT()
  if (!list.length) return null
  const mode = (p: MyPayments[number]) => tr(`mine.method.${p.method}` as MessageKey)
  const day = (iso: string) => tr.date(iso, { dateStyle: 'short' })
  return (
    <View style={styles.payments}>
      <Text style={desk.h2}>{tr('mine.payments')}</Text>
      {list.map((p) =>
        compact ? (
          // Téléphone : la ligne de caisse (colonnes) n'y tient pas
          <ResultRow
            key={p.id}
            title={`${p.tournament} · ${p.for}`}
            meta={`${day(p.at)} · ${mode(p)}${p.refundedCents ? ` · ${tr('mine.refunded', { amount: tr.money(p.refundedCents) })}` : ''}`}
            value={tr.money(p.amountCents - p.refundedCents)}
          />
        ) : (
          <PaymentRow
            key={p.id}
            team={`${p.tournament} · ${p.for}`}
            event={`${tr.label(p.event)} · ${day(p.at)}`}
            amount={tr.money(p.amountCents - p.refundedCents)}
            mode={mode(p)}
            state={p.method === 'WAIVED' ? 'offert' : (STATE[p.status] ?? 'paye')}
          />
        ),
      )}
    </View>
  )
}

/** Prochain match à jouer, tous tournois confondus. */
function nextMatch(d: MyTournaments | null) {
  return d?.tournaments
    .filter((t) => t.upcoming)
    .flatMap((t) => t.matches.filter((m) => m.scheduledAt && m.won === null).map((m) => ({ t, m })))
    .sort((a, b) => (a.m.scheduledAt ?? '').localeCompare(b.m.scheduledAt ?? ''))[0]
}

/** Espace joueur (PJA-65) : tous mes tournois Padel JA, convocations, résultats, agenda. */
export default function MyTournamentsScreen() {
  const tr = useT()
  const time = (d: string) => tr.date(d, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
  const desktop = useDesktop()
  const [d, setD] = useState<MyTournaments | null>(null)
  const [payments, setPayments] = useState<MyPayments>([])
  const [me, setMe] = useState<MyPlayerProfile | null>(null)
  const [, setError] = useToastError()
  const [copied, setCopied] = useState(false)
  const [profileDone, setProfileDone] = useState(false)
  const account = useAccount()
  // « Gérer mon inscription » s'ouvre en panneau latéral, la liste est relue à la fermeture
  const [managing, setManaging] = useState<string | null>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const loadTournaments = useCallback(() => {
    api
      .GET('/me/tournaments')
      .then((res) => (res.data ? setD(res.data) : setError(errorMessage(res.error))))
  }, [])

  useEffect(() => {
    loadTournaments()
    api.GET('/me/payments').then(({ data }) => setPayments(data ?? []))
    // En-tête de la maquette J6 : « THOMAS DUPONT · LICENCE 4520 118 · 1 240 PTS »
    api.GET('/me/player').then(({ data: p }) => {
      if (!p?.saved) return
      setProfileDone(true)
      setMe(p)
    })
  }, [loadTournaments])
  const who = me
    ? [
        `${me.firstName} ${me.lastName}`,
        me.licence && tr('player.licenceNumber', { n: licenceLabel(me.licence) }),
        me.ranking && tr('player.points', { n: tr.num(me.ranking) }),
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

  const summary = d
    ? [
        tr.n('mine.count', d.stats.tournaments),
        tr.n('mine.matches', d.stats.played),
        tr.n('mine.wins', d.stats.won),
      ].join(' · ')
    : ''
  const calendarUrl = d ? withLang(d.calendarUrl) : ''
  const webcal = calendarUrl.replace(/^https?:/, 'webcal:')
  const open = (t: MyTournaments['tournaments'][number]) =>
    t.upcoming && t.convocationId
      ? router.push({ pathname: '/c/[id]', params: { id: t.convocationId } })
      : router.push({ pathname: '/t/[code]', params: { code: t.code } })
  const card = (t: MyTournaments['tournaments'][number]) => (
    <TournamentCard
      key={`${t.code}${t.event}`}
      day={String(new Date(t.startsOn).getDate())}
      month={tr.date(t.startsOn, { month: 'short', timeZone: 'UTC' })}
      title={t.name}
      club={t.club}
      events={tr.label(t.event)}
      places={statusLine(tr, t)}
      tone={!t.upcoming ? undefined : t.status === 'WAITLIST' ? 'alerte' : 'piste'}
      onPress={() => open(t)}
    />
  )

  // Compte neuf, aucune inscription : écran d'accueil en trois étapes (maquette J11, J11m)
  if (d && !d.tournaments.length) {
    const welcome = (
      <PlayerWelcome email={account?.email ?? ''} profileDone={profileDone} desktop={desktop} />
    )
    const kicker = `${tr('welcome.kicker')}${account?.email ? ` · ${account.email}` : ''}`
    if (desktop)
      return (
        <ScrollView contentContainerStyle={styles.deskPage}>
          <PageHeader kicker={kicker.toUpperCase()} title={tr('welcome.title')} tone="piste" />
          {welcome}
        </ScrollView>
      )
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <Header>
            <Kicker>{kicker.toUpperCase()}</Kicker>
            <Title>{tr('welcome.title')}</Title>
          </Header>
          {welcome}
        </ScrollView>
      </SafeAreaView>
    )
  }

  if (desktop) {
    const upcoming = d?.tournaments.filter((t) => t.upcoming && t.status !== 'WAITLIST') ?? []
    const waiting = d?.tournaments.filter((t) => t.upcoming && t.status === 'WAITLIST') ?? []
    const past = d?.tournaments.filter((t) => !t.upcoming) ?? []
    const next = nextMatch(d)
    return (
      <ScrollView contentContainerStyle={styles.deskPage}>
        <PageHeader
          kicker={who ? who.toUpperCase() : d ? summary : ''}
          title={tr('nav.myTournaments')}
          tone="piste"
        >
          {d ? (
            <Button
              label={tr('mine.addCalendar')}
              variant="blanc"
              onPress={() => webcal && Linking.openURL(webcal)}
            />
          ) : null}
        </PageHeader>
        <View style={styles.deskCols}>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>{tr('mine.upcoming')}</Text>
            {upcoming.length ? (
              upcoming.map((t) => (
                <View key={`${t.code}${t.event}`} style={styles.item}>
                  {card(t)}
                  <Actions t={t} onManage={setManaging} onPay={setPaying} />
                </View>
              ))
            ) : (
              <Meta>{tr('mine.noUpcoming')}</Meta>
            )}
            {next?.m.scheduledAt ? (
              <NextMatchCard
                compact
                kicker={tr('mine.convocation')}
                time={tr.date(next.m.scheduledAt, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                court={next.m.court && tr.label(next.m.court)}
                opponent={`${next.t.name} · ${tr('common.versus', { name: next.m.opponent || tr('mine.opponentTbd') })}`}
              />
            ) : null}
          </View>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>{tr('regStatus.WAITLIST')}</Text>
            {waiting.length ? (
              waiting.map((t) => (
                <View key={`${t.code}${t.event}`} style={styles.item}>
                  {card(t)}
                  <Actions t={t} onManage={setManaging} onPay={setPaying} />
                </View>
              ))
            ) : (
              <Meta>{tr('mine.noWaitlist')}</Meta>
            )}
            {waiting.length ? <Meta>{tr('mine.waitlistHint')}</Meta> : null}
          </View>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>{tr('mine.past')}</Text>
            {past.length ? null : <Meta>{tr('mine.noPast')}</Meta>}
            {past.map((t) => (
              <Pressable key={`${t.code}${t.event}`} onPress={() => open(t)}>
                <ResultRow
                  title={t.name}
                  meta={`${tr.date(t.startsOn, { day: '2-digit', month: '2-digit', timeZone: 'UTC' })} · ${tr.label(t.event)}${partnerOf(t) ? ` · ${tr('mine.withShort', { name: partnerOf(t) ?? '' })}` : ''}`}
                  value={
                    t.cancelled
                      ? tr('club.public.cancelled')
                      : tr('mine.record', {
                          won: t.matches.filter((m) => m.won).length,
                          lost: t.matches.filter((m) => m.won === false).length,
                        })
                  }
                />
              </Pressable>
            ))}
          </View>
        </View>
        {d ? (
          <View style={styles.deskPad}>
            <Payments list={payments} />
            <PlayerStats />
          </View>
        ) : null}
        <ManageRegistrationPanel
          token={managing}
          onClose={() => {
            setManaging(null)
            loadTournaments()
          }}
        />
        <PaySharePanel
          token={paying}
          onClose={() => {
            setPaying(null)
            loadTournaments()
          }}
        />
      </ScrollView>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, desktop && deskScreen.content]}>
        <Header style={desktop && deskScreen.header}>
          <Kicker style={desktop && deskScreen.kicker}>{summary.toUpperCase()}</Kicker>
          <Title style={desktop && deskScreen.title}>{tr('nav.myTournaments')}</Title>
          {who ? <Meta>{who}</Meta> : null}
        </Header>
        <DeskBody desktop={desktop}>
          {d ? <PlayerStats /> : null}
          {d?.stats.categories.length ? (
            <Meta>
              {tr('mine.categories', { list: d.stats.categories.map(tr.label).join(', ') })}
            </Meta>
          ) : null}
          {d ? (
            <View style={styles.inline}>
              <Button
                label={tr('public.addToCalendar')}
                onPress={() => webcal && Linking.openURL(webcal)}
              />
              <Button
                label={tr(copied ? 'share.linkCopied' : 'mine.copyCalendar')}
                variant="contour"
                onPress={async () => {
                  // Google Agenda : « Autres agendas › À partir de l'URL »
                  if (Platform.OS === 'web') await navigator.clipboard.writeText(calendarUrl)
                  else await Share.share({ message: calendarUrl })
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
                  {tr('mine.convocation').toUpperCase()} ·{' '}
                  {tr
                    .date(at, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'short',
                    })
                    .toUpperCase()}
                </Text>
                <Text style={styles.heroTime}>
                  {hourMinute(tr, at)}
                  {next.m.court ? ` · ${tr.label(next.m.court)}` : ''}
                </Text>
                <Text style={styles.heroInfo}>
                  {next.t.name} ·{' '}
                  {tr('common.versus', { name: next.m.opponent || tr('mine.opponentTbd') })}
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
                  {m.court ? `${tr.label(m.court)} · ` : ''}
                  {tr('common.versus', { name: m.opponent || '?' })}
                  {m.score ? ` · ${m.score}` : ''}
                  {m.won === null ? '' : ` · ${tr(m.won ? 'mine.won' : 'mine.lost')}`}
                </Meta>
              ))}
              <View style={styles.inline}>
                {t.upcoming && t.convocationId ? (
                  <Button
                    label={tr('mesTournois.maConvocation')}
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
                  label={tr(t.upcoming ? 'common.tournamentPage' : 'public.tab.results')}
                  variant="discret"
                  onPress={() => router.push({ pathname: '/t/[code]', params: { code: t.code } })}
                />
              </View>
              <Actions t={t} onManage={setManaging} onPay={setPaying} />
            </View>
          ))}
          <Payments list={payments} compact />
          <Button
            label={tr('ja.monProfilJoueur')}
            variant="contour"
            onPress={() => router.push('/profil-joueur')}
          />
        </DeskBody>
        <ManageRegistrationPanel
          token={managing}
          onClose={() => {
            setManaging(null)
            loadTournaments()
          }}
        />
        <PaySharePanel
          token={paying}
          onClose={() => {
            setPaying(null)
            loadTournaments()
          }}
        />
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
  actions: { gap: 6 },
  payments: { gap: 8, marginBottom: 24 },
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
