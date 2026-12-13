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
import { type MyPayments, type MyTournaments, PAYMENT_METHOD_LABELS } from '@padelja/shared'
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
import { useAccount } from '@/lib/space'

const STATUS: Record<string, string> = {
  CONFIRMED: 'Inscrit',
  WILDCARD: 'Wild card',
  QUALIFYING: 'Qualifications',
  WAITLIST: "Liste d'attente",
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Retiré',
  SOLO: 'Inscrit, en attente de partenaire',
}
/** Mon partenaire (pas moi) : l'autre part de la paire, sinon l'autre nom de « A / B ». */
const partnerOf = (t: { pair: string; shares: { player: string; mine: boolean }[] }) => {
  const mine = t.shares.find((s) => s.mine)?.player
  const other = t.shares.find((s) => !s.mine)?.player
  if (other) return other
  const names = t.pair.split(' / ')
  return names.length > 1 ? (names.find((n) => n !== mine) ?? null) : null
}
/** « Inscrit, avec Hugo Martin », « Liste d'attente, avec … », « Inscrit, en attente de partenaire ». */
const statusLine = (t: Parameters<typeof partnerOf>[0] & { status: string }) => {
  const label = STATUS[t.status] ?? t.status
  const partner = t.status === 'SOLO' ? null : partnerOf(t)
  return partner ? `${label}, avec ${partner}` : label
}
const amount = (cents: number) =>
  `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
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
  if (!t.upcoming) return null
  const mine = t.shares.find((s) => s.mine)
  const others = t.shares.filter((s) => !s.mine && s.remainingCents > 0)
  return (
    <View style={styles.actions}>
      {others.map((s) => (
        <Meta key={s.payToken}>
          Part de {s.player} : {amount(s.remainingCents)} à régler
        </Meta>
      ))}
      <View style={styles.inline}>
        {mine && mine.remainingCents > 0 ? (
          <Button
            label={`Payer ma part · ${amount(mine.remainingCents)}`}
            onPress={() => onPay(mine.payToken)}
          />
        ) : null}
        {!mine?.remainingCents && others[0] ? (
          <Button
            label="Payer la part restante"
            variant="contour"
            onPress={() => onPay(others[0]?.payToken as string)}
          />
        ) : null}
        {t.manageToken ? (
          <Button
            label="Gérer mon inscription"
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
  if (!list.length) return null
  const mode = (p: MyPayments[number]) =>
    p.method === 'ONLINE' ? 'En ligne' : (PAYMENT_METHOD_LABELS[p.method] ?? p.method)
  return (
    <View style={styles.payments}>
      <Text style={desk.h2}>Mes paiements</Text>
      {list.map((p) =>
        compact ? (
          // Téléphone : la ligne de caisse (colonnes) n'y tient pas
          <ResultRow
            key={p.id}
            title={`${p.tournament} · ${p.for}`}
            meta={`${new Date(p.at).toLocaleDateString('fr-FR')} · ${mode(p)}${p.refundedCents ? ` · ${amount(p.refundedCents)} remboursés` : ''}`}
            value={amount(p.amountCents - p.refundedCents)}
          />
        ) : (
          <PaymentRow
            key={p.id}
            team={`${p.tournament} · ${p.for}`}
            event={`${p.event} · ${new Date(p.at).toLocaleDateString('fr-FR')}`}
            amount={amount(p.amountCents - p.refundedCents)}
            mode={mode(p)}
            state={p.method === 'WAIVED' ? 'offert' : (STATE[p.status] ?? 'paye')}
          />
        ),
      )}
    </View>
  )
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
  const [payments, setPayments] = useState<MyPayments>([])
  const [who, setWho] = useState('')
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
      setWho(
        [
          `${p.firstName} ${p.lastName}`,
          p.licence && `licence ${licenceLabel(p.licence)}`,
          p.ranking && `${p.ranking.toLocaleString('fr-FR')} pts`,
        ]
          .filter(Boolean)
          .join(' · '),
      )
    })
  }, [loadTournaments])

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
      events={t.event}
      places={statusLine(t)}
      tone={!t.upcoming ? undefined : t.status === 'WAITLIST' ? 'alerte' : 'piste'}
      onPress={() => open(t)}
    />
  )

  // Compte neuf, aucune inscription : écran d'accueil en trois étapes (maquette J11, J11m)
  if (d && !d.tournaments.length) {
    const welcome = (
      <PlayerWelcome email={account?.email ?? ''} profileDone={profileDone} desktop={desktop} />
    )
    const kicker = `Nouveau compte${account?.email ? ` · ${account.email}` : ''}`
    if (desktop)
      return (
        <ScrollView contentContainerStyle={styles.deskPage}>
          <PageHeader kicker={kicker.toUpperCase()} title="Bienvenue" tone="piste" />
          {welcome}
        </ScrollView>
      )
    return (
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <Header>
            <Kicker>{kicker.toUpperCase()}</Kicker>
            <Title>Bienvenue</Title>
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
          kicker={
            who
              ? who.toUpperCase()
              : d
                ? `${d.stats.tournaments} tournoi${d.stats.tournaments > 1 ? 's' : ''} · ${d.stats.played} matchs · ${d.stats.won} victoire${d.stats.won > 1 ? 's' : ''}`
                : ''
          }
          title="Mes tournois"
          tone="piste"
        >
          {d ? (
            <Button
              label="Ajouter au calendrier (.ics)"
              variant="blanc"
              onPress={() => webcal && Linking.openURL(webcal)}
            />
          ) : null}
        </PageHeader>
        <View style={styles.deskCols}>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>À venir</Text>
            {upcoming.length ? (
              upcoming.map((t) => (
                <View key={`${t.code}${t.event}`} style={styles.item}>
                  {card(t)}
                  <Actions t={t} onManage={setManaging} onPay={setPaying} />
                </View>
              ))
            ) : (
              <Meta>Aucune inscription à venir.</Meta>
            )}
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
            {waiting.length ? (
              waiting.map((t) => (
                <View key={`${t.code}${t.event}`} style={styles.item}>
                  {card(t)}
                  <Actions t={t} onManage={setManaging} onPay={setPaying} />
                </View>
              ))
            ) : (
              <Meta>Aucune liste d'attente.</Meta>
            )}
            {waiting.length ? <Meta>Tu seras prévenu si une place se libère.</Meta> : null}
          </View>
          <View style={styles.deskCol}>
            <Text style={desk.h2}>Passés</Text>
            {past.length ? null : <Meta>Pas encore de tournoi joué.</Meta>}
            {past.map((t) => (
              <Pressable key={`${t.code}${t.event}`} onPress={() => open(t)}>
                <ResultRow
                  title={t.name}
                  meta={`${new Date(t.startsOn).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} · ${t.event}${partnerOf(t) ? ` · avec ${partnerOf(t)}` : ''}`}
                  value={`${t.matches.filter((m) => m.won).length} V · ${t.matches.filter((m) => m.won === false).length} D`}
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
          <Kicker style={desktop && deskScreen.kicker}>
            {d
              ? `${d.stats.tournaments} TOURNOI${d.stats.tournaments > 1 ? 'S' : ''} · ${d.stats.played} MATCHS · ${d.stats.won} VICTOIRE${d.stats.won > 1 ? 'S' : ''}`
              : ''}
          </Kicker>
          <Title style={desktop && deskScreen.title}>Mes tournois</Title>
          {who ? <Meta>{who}</Meta> : null}
        </Header>
        <DeskBody desktop={desktop}>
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
              <Actions t={t} onManage={setManaging} onPay={setPaying} />
            </View>
          ))}
          <Payments list={payments} compact />
          <Button
            label="Mon profil joueur"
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
