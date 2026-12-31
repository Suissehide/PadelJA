import {
  Button,
  Checkbox,
  ChoiceList,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Kicker,
  Label,
  ListRow,
  Meta,
  rules,
  SidePanel,
  Steps,
  useToastError,
} from '@padelja/design-system'
import type {
  AvailabilitySlots,
  FavoritePartner,
  MessageKey,
  RegistrationPage,
} from '@padelja/shared'
import { type Href, Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { desk } from '@/components/Desk'
import { LanguagePicker } from '@/components/LanguagePicker'
import { ManageRegistrationPanel } from '@/components/ManageRegistration'
import { MeCard, PartnerPicker } from '@/components/RegisterPair'
import { SpotWatchButton } from '@/components/SpotWatchButton'
import { TournamentGone, useTournamentGone } from '@/components/TournamentGone'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { type T, useT } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { useAccount } from '@/lib/space'

type Sex = 'M' | 'F'
type Player = {
  licence: string
  lastName: string
  firstName: string
  birthYear: string
  ranking: string
  sex: Sex
}
const SEXES: { value: Sex; label: MessageKey }[] = [
  { value: 'M', label: 'player.male' },
  { value: 'F', label: 'player.female' },
]
const empty = (sex: Sex): Player => ({
  licence: '',
  lastName: '',
  firstName: '',
  birthYear: '',
  ranking: '',
  sex,
})
const perPlayer = (t: T, cents: number) => t('public.perPlayer', { price: t.money(cents) })
const MODES: { value: 'PAIR' | 'SOLO'; label: MessageKey }[] = [
  { value: 'PAIR', label: 'reg.mode.pair' },
  { value: 'SOLO', label: 'reg.mode.solo' },
]
const day = (t: T, iso: string) =>
  t.date(iso, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })

function PlayerFields({
  title,
  code,
  value,
  onChange,
}: {
  /** « TOI », « TON PARTENAIRE », « MON PARTENAIRE »… */
  title: string
  code: string
  value: Player
  onChange: (p: Player) => void
}) {
  const t = useT()
  const set = (k: keyof Player) => (v: string) => onChange({ ...value, [k]: v })
  const [known, setKnown] = useState(false)
  // Licence complète : si le joueur a déjà joué au club, sa fiche remplit le reste du formulaire
  async function setLicence(licence: string) {
    onChange({ ...value, licence })
    setKnown(false)
    const digits = licence.replace(/\D/g, '')
    if (digits.length < 7) return
    const { data } = await api.GET('/public/tournaments/{code}/players/{licence}', {
      params: { path: { code, licence: digits } },
    })
    if (!data) return
    setKnown(true)
    onChange({
      licence,
      lastName: data.lastName,
      firstName: data.firstName,
      birthYear: data.birthYear ? String(data.birthYear) : '',
      ranking: data.ranking ? String(data.ranking) : '',
      sex: data.sex,
    })
  }
  return (
    <View style={styles.block}>
      <Kicker>{title}</Kicker>
      <Field
        label={t('player.licence')}
        value={value.licence}
        onChangeText={setLicence}
        keyboardType="number-pad"
      />
      {known ? <Meta>{t('reg.known')}</Meta> : null}
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={t('player.lastName')}
            value={value.lastName}
            onChangeText={set('lastName')}
            autoCapitalize="characters"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={t('player.firstName')}
            value={value.firstName}
            onChangeText={set('firstName')}
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={t('player.birthYear')}
            value={value.birthYear}
            onChangeText={set('birthYear')}
            keyboardType="number-pad"
            placeholder="1995"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={t('player.ranking')}
            value={value.ranking}
            onChangeText={set('ranking')}
            keyboardType="number-pad"
            placeholder={t('player.unranked')}
          />
        </View>
      </View>
      <Choices
        options={SEXES.map((s) => ({ ...s, label: t(s.label) }))}
        value={value.sex}
        onChange={(sex) => onChange({ ...value, sex })}
      />
    </View>
  )
}

/**
 * Inscription d'une paire en ligne, sans compte (PJA-53) : épreuve, deux licences, contact du
 * capitaine. La confirmation donne le lien de gestion (aussi envoyé par e-mail).
 */
export default function InscriptionPage() {
  const t = useT()
  /** `event` : épreuve d'où vient le joueur (place libérée). */
  const { code, event: wanted } = useLocalSearchParams<{ code: string; event?: string }>()
  const [page, setPage] = useState<RegistrationPage | null>(null)
  const [eventId, setEventId] = useState<string | null>(null)
  const [players, setPlayers] = useState<[Player, Player]>([empty('M'), empty('M')])
  const [mode, setMode] = useState<'PAIR' | 'SOLO'>('PAIR')
  const [partnerEmail, setPartnerEmail] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  // Disponibilités : celles du profil joueur, plus saisies à l'inscription (demande de Léo, 13/12)
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlots>(null)
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const [error, setError] = useToastError()
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<{
    status: string
    waitlistRank: number | null
    manageUrl: string
    paymentDue: boolean
  } | null>(null)
  const openedAt = useRef(Date.now())
  // Retour à l'étape Paire : le renvoi modifie l'inscription envoyée au lieu d'en créer une autre
  const [replaceToken, setReplaceToken] = useState<string | undefined>()
  const manageToken = done?.manageUrl.split('/').pop() ?? ''
  const backToForm = () => {
    setReplaceToken(manageToken)
    setPanel(null)
    setDone(null)
  }
  // Espace joueur : connecté, le formulaire part du profil et propose les partenaires favoris
  const account = useAccount()
  const [partners, setPartners] = useState<FavoritePartner[]>([])
  // Panneaux « Mes infos » et « Autre partenaire » (maquette JI-B2, JI-B3) : on garde l'état
  // d'avant l'ouverture pour « Annuler »
  const [panel, setPanel] = useState<'me' | 'partner' | 'manage' | null>(null)
  const before = useRef<{ players: [Player, Player]; phone: string; email: string } | null>(null)
  const [saveProfile, setSaveProfile] = useState(true)
  const [addFavorite, setAddFavorite] = useState(true)
  const openPanel = (k: 'me' | 'partner') => {
    before.current = { players, phone, email: k === 'me' ? email : partnerEmail }
    if (k === 'partner') setPlayers(([first]) => [first, empty(players[1].sex)])
    setPanel(k)
  }
  const cancelPanel = () => {
    const b = before.current
    if (b) {
      setPlayers(b.players)
      setPhone(b.phone)
      if (panel === 'me') setEmail(b.email)
      else setPartnerEmail(b.email)
    }
    setPanel(null)
  }
  const validateMe = () => {
    setPanel(null)
    const me = players[0]
    if (!saveProfile || !me.firstName.trim() || !me.lastName.trim()) return
    api
      .PUT('/me/player', {
        body: {
          licence: me.licence.trim() || null,
          firstName: me.firstName,
          lastName: me.lastName,
          sex: me.sex,
          birthYear: me.birthYear ? Number(me.birthYear) : null,
          ranking: me.ranking ? Number(me.ranking) : null,
          clubName: profile.current?.clubName ?? '',
          phone: phone.trim(),
          availabilitySlots,
          shareWithClubs: true,
        },
      })
      .then(({ data }) => {
        if (data && profile.current) profile.current.saved = true
      })
  }
  // Profil jamais enregistré : la première inscription le crée, la suivante est déjà remplie
  const profile = useRef<{ saved: boolean; clubName: string | null } | null>(null)
  useEffect(() => {
    if (!account) return
    setEmail((e) => e || account.email)
    api.GET('/me/partners').then(({ data }) => setPartners(data ?? []))
    // Profil enregistré, ou à défaut la proposition tirée du compte et des inscriptions passées
    api.GET('/me/player').then(({ data: p }) => {
      if (!p) return
      profile.current = { saved: p.saved, clubName: p.clubName }
      setPlayers(([first, second]) => [
        first.licence
          ? first
          : {
              licence: p.licence ?? '',
              lastName: p.lastName,
              firstName: p.firstName,
              birthYear: p.birthYear ? String(p.birthYear) : '',
              ranking: p.ranking ? String(p.ranking) : '',
              sex: p.sex ?? first.sex,
            },
        second,
      ])
      setPhone((x) => x || (p.phone ?? ''))
      if (p.availabilitySlots) {
        setAvailabilitySlots(p.availabilitySlots)
      }
    })
  }, [account])
  const pickPartner = (f: FavoritePartner) => {
    setPlayers(([first]) => [
      first,
      {
        licence: f.licence,
        lastName: f.lastName,
        firstName: f.firstName,
        birthYear: f.birthYear ? String(f.birthYear) : '',
        ranking: f.ranking ? String(f.ranking) : '',
        sex: f.sex,
      },
    ])
    if (f.email) setPartnerEmail(f.email)
  }

  const load = useCallback(async () => {
    const res = await api.GET('/public/tournaments/{code}/registration', {
      params: { path: { code: code.toUpperCase() } },
    })
    if (res.data) setPage(res.data)
    else setError(errorMessage(res.error))
  }, [code])
  useEffect(() => {
    load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [load])

  const pickEvent = (id: string) => {
    const e = page?.events.find((x) => x.id === id)
    if (!e?.open) return
    setEventId(e.id)
    // Sexe proposé selon l'épreuve : Dames, Messieurs, Mixte (un homme, une femme)
    const a: Sex = e.gender === 'WOMEN' ? 'F' : 'M'
    const b: Sex = e.gender === 'MEN' ? 'M' : 'F'
    setPlayers(([p, q]) => [
      { ...p, sex: a },
      { ...q, sex: b },
    ])
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: une fois, au premier chargement des épreuves
  useEffect(() => {
    if (wanted && !eventId) pickEvent(wanted)
  }, [!!page, wanted])

  const event = page?.events.find((e) => e.id === eventId)
  const desktop = useDesktop()
  const gone = useTournamentGone(code, !page && !!error)
  if (gone) return <TournamentGone gone={gone} />

  const solo = mode === 'SOLO'
  async function submit() {
    if (!event) return
    setError(null)
    setSending(true)
    const res = await api.POST('/public/events/{eventId}/registrations', {
      params: { path: { eventId: event.id } },
      body: {
        players: (solo ? players.slice(0, 1) : players).map((p) => ({
          licence: p.licence,
          lastName: p.lastName,
          firstName: p.firstName,
          sex: p.sex,
          birthYear: p.birthYear ? Number(p.birthYear) : null,
          ranking: p.ranking ? Number(p.ranking) : null,
        })) as never,
        email: email.trim(),
        partnerEmail: solo ? undefined : partnerEmail.trim() || undefined,
        phone: phone.trim(),
        availability: '',
        availabilitySlots,
        consent: consent as true,
        website,
        elapsedMs: Date.now() - openedAt.current,
        replaceToken,
      },
    })
    setSending(false)
    if (res.data) {
      setDone(res.data)
      // Connecté sans profil enregistré : on garde ce qui vient d'être saisi pour la prochaine fois
      const me = players[0]
      if (account && profile.current && !profile.current.saved && me.lastName && me.firstName)
        api.PUT('/me/player', {
          body: {
            licence: me.licence.trim() || null,
            firstName: me.firstName,
            lastName: me.lastName,
            sex: me.sex,
            birthYear: me.birthYear ? Number(me.birthYear) : null,
            ranking: me.ranking ? Number(me.ranking) : null,
            clubName: profile.current.clubName ?? '',
            phone: phone.trim(),
            availabilitySlots,
            shareWithClubs: true,
          },
        })
      // Connecté : le partenaire rejoint les favoris pour la prochaine inscription
      const partner = players[1]
      if (account && !solo && partner.licence && addFavorite)
        api.POST('/me/partners', {
          body: {
            licence: partner.licence,
            lastName: partner.lastName,
            firstName: partner.firstName,
            sex: partner.sex,
            birthYear: partner.birthYear ? Number(partner.birthYear) : null,
            ranking: partner.ranking ? Number(partner.ranking) : null,
            email: partnerEmail.trim() || null,
          },
        })
    } else setError(errorMessage(res.error))
    load()
  }

  const submitButton = (
    <Button
      label={
        sending
          ? t('reg.sending')
          : replaceToken
            ? t('reg.saveChanges')
            : !event || event.freeSpots
              ? t('reg.submit')
              : t('reg.submitWaitlist')
      }
      arrow
      disabled={sending || !consent || !event}
      onPress={submit}
    />
  )
  const body = (
    <>
      <ClubBrandBar brand={page?.brand} />
      {page ? (
        <>
          <Kicker>
            {page.tournament.name.toUpperCase()} · {page.tournament.clubName.toUpperCase()}
          </Kicker>
          <Text style={styles.title}>
            {done?.status === 'WAITLIST'
              ? t('reg.title.waitlist')
              : done?.status === 'SOLO'
                ? t('reg.title.solo')
                : t('reg.submit')}
          </Text>
        </>
      ) : null}

      {done ? (
        <View style={styles.block}>
          {done.status === 'WAITLIST' ? (
            <View style={styles.rankRow}>
              <Text style={styles.rank}>{done.waitlistRank ?? '?'}</Text>
              <Text style={[styles.big, styles.grow]}>
                {t('reg.waitlistRank', { rank: done.waitlistRank ?? '?' })}
              </Text>
            </View>
          ) : (
            <Text style={styles.bigTitle}>
              {t(done.status === 'SOLO' ? 'reg.done.solo' : 'reg.done.ok')}
            </Text>
          )}
          <Meta>
            {t(
              done.status === 'WAITLIST'
                ? 'reg.done.waitlistHint'
                : done.status === 'SOLO'
                  ? 'reg.done.soloHint'
                  : done.paymentDue
                    ? 'reg.done.payHint'
                    : 'reg.done.mailHint',
            )}{' '}
            {t('reg.done.keepLink')}
          </Meta>
          {done.paymentDue ? (
            <Button label={`${t('reg.payMine')} →`} onPress={() => setPanel('manage')} />
          ) : null}
          <Text accessibilityRole="link" onPress={() => setPanel('manage')} style={styles.link}>
            {t('reg.manage')}
          </Text>
          <Text accessibilityRole="link" onPress={backToForm} style={styles.link}>
            {t('reg.editPair')}
          </Text>
          <Link
            href={{ pathname: '/t/[code]', params: { code: code.toUpperCase() } }}
            style={styles.link}
          >
            {t('common.tournamentPage')}
          </Link>
        </View>
      ) : page ? (
        <>
          {page.tournament.refundPolicy ? <Meta>{page.tournament.refundPolicy}</Meta> : null}
          <Text style={styles.section}>{t('reg.section.event')}</Text>
          <ChoiceList
            options={page.events.map((e) => ({
              value: e.id,
              title: `${t.label(e.label)} · ${
                e.cancelled
                  ? t('public.event.cancelled')
                  : e.freeSpots
                    ? t.n('reg.spots', e.freeSpots)
                    : t('reg.full', { n: e.waitlist })
              }`,
              detail: [
                e.cancelled
                  ? t('public.event.cancelled')
                  : !e.open
                    ? t('public.event.closed')
                    : e.closesAt
                      ? t('reg.until', { date: day(t, e.closesAt) })
                      : t('public.event.open'),
                e.priceCents && perPlayer(t, e.priceCents),
                e.cutAt && t('reg.cut', { date: day(t, e.cutAt) }),
              ]
                .filter(Boolean)
                .join(' · '),
            }))}
            value={eventId ?? ''}
            onChange={pickEvent}
          />

          {event ? (
            <>
              {event.freeSpots ? null : <SpotWatchButton eventId={event.id} />}
              <Text style={styles.section}>{t('reg.section.registration')}</Text>
              <Choices
                options={MODES.map((m) => ({ ...m, label: t(m.label) }))}
                value={mode}
                onChange={setMode}
              />
              {event.solos ? <Meta>{t.n('reg.solos', event.solos)}</Meta> : null}
              {event.priceCents ? (
                <Meta>
                  {perPlayer(t, event.priceCents)}
                  {event.rates.length
                    ? ` · ${event.rates.map((r) => `${r.label} ${t.money(r.priceCents)}`).join(' · ')} ${t('reg.ratesHint')}`
                    : ''}
                  . {t('reg.eachPays')}
                </Meta>
              ) : null}
              {account ? (
                <>
                  <Text style={styles.section}>{t('reg.section.me')}</Text>
                  <MeCard
                    me={players[0]}
                    phone={phone}
                    onChange={(me) => setPlayers(([, second]) => [me, second])}
                    onPhone={setPhone}
                    onEdit={() => openPanel('me')}
                  />
                  {solo ? null : (
                    <>
                      <Text style={styles.section}>{t('reg.section.partner')}</Text>
                      {partners.length ? (
                        <PartnerPicker
                          partners={partners}
                          selected={players[1].licence}
                          me={players[0]}
                          gender={event.gender}
                          eventLabel={t.label(event.label)}
                          email={partnerEmail}
                          onEmail={setPartnerEmail}
                          onPick={(f) => {
                            pickPartner(f)
                            setPartnerEmail(f.email ?? '')
                          }}
                          onOther={() => openPanel('partner')}
                          onSolo={() => setMode('SOLO')}
                        />
                      ) : (
                        <>
                          <PlayerFields
                            title={t('reg.section.identity')}
                            code={code}
                            value={players[1]}
                            onChange={(v) => setPlayers(([first]) => [first, v])}
                          />
                          <Field
                            label={t('reg.partnerEmail')}
                            value={partnerEmail}
                            onChangeText={setPartnerEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            placeholder={t('reg.partnerEmailHint')}
                          />
                        </>
                      )}
                      {partners.length &&
                      players[1].licence &&
                      !partners.some((f) => f.licence === players[1].licence) ? (
                        <Meta>
                          {t('reg.partnerChosen', {
                            name: `${players[1].firstName} ${players[1].lastName}`,
                            licence: players[1].licence,
                          })}
                        </Meta>
                      ) : null}
                    </>
                  )}
                </>
              ) : (
                (solo ? players.slice(0, 1) : players).map((p, i) => (
                  <PlayerFields
                    // biome-ignore lint/suspicious/noArrayIndexKey: toi et ton partenaire
                    key={i}
                    title={t(i ? 'reg.section.yourPartner' : 'reg.section.you')}
                    code={code}
                    value={p}
                    onChange={(v) =>
                      setPlayers(players.map((x, j) => (j === i ? v : x)) as [Player, Player])
                    }
                  />
                ))
              )}
              {account ? null : (
                <View style={styles.block}>
                  <Kicker>{t(solo ? 'reg.section.contact' : 'reg.section.captain')}</Kicker>
                  <Field
                    label={t('player.email')}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  {solo ? null : (
                    <Field
                      label={t('reg.player2Email')}
                      value={partnerEmail}
                      onChangeText={setPartnerEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholder={t('reg.partnerEmailHint')}
                    />
                  )}
                  <Field
                    label={t('player.phone')}
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                  />
                </View>
              )}
              {/* Anti-robot : invisible pour un humain, rempli par les robots */}
              {Platform.OS === 'web' ? (
                <TextInput
                  value={website}
                  onChangeText={setWebsite}
                  style={styles.trap}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden
                  nativeID="website"
                />
              ) : null}
              <Checkbox checked={consent} onChange={setConsent}>
                <Meta>
                  {t.rich('reg.consent', {
                    link: (
                      <Link
                        href={`${SITE_URL}/confidentialite` as Href}
                        target="_blank"
                        style={styles.legalLink}
                      >
                        {t('reg.consentLink')}
                      </Link>
                    ),
                  })}
                </Meta>
              </Checkbox>
              {desktop ? null : submitButton}
            </>
          ) : null}
        </>
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
      <PoweredBy brand={page?.brand} />
      {desktop ? null : <LanguagePicker />}
    </>
  )

  const panels = (
    <>
      <ManageRegistrationPanel
        token={panel === 'manage' && done ? manageToken : null}
        onClose={() => setPanel(null)}
        onEditPair={backToForm}
        onChange={(r) => {
          // Désistée depuis le panneau : le formulaire revient pour une nouvelle inscription
          if (r.status !== 'WITHDRAWN') return
          setPanel(null)
          setDone(null)
          setReplaceToken(undefined)
        }}
      />
      <SidePanel
        open={panel === 'me'}
        onClose={cancelPanel}
        label={t('reg.myInfo')}
        width={480}
        head={<Text style={styles.panelTitle}>{t('reg.myInfo').toUpperCase()}</Text>}
        footer={
          <View style={styles.inline}>
            <Button label={t('reg.apply')} onPress={validateMe} />
            <Button label={t('common.cancel')} variant="discret" onPress={cancelPanel} />
          </View>
        }
      >
        <View style={styles.panelBody}>
          <PlayerFields
            title={t('reg.section.me')}
            code={code}
            value={players[0]}
            onChange={(v) => setPlayers(([, second]) => [v, second])}
          />
          <Field
            label={t('player.phoneConvocations')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Field
            label={t('player.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Checkbox
            checked={saveProfile}
            onChange={setSaveProfile}
            label={t('reg.saveProfile')}
            detail={t('reg.saveProfileHint')}
          />
        </View>
      </SidePanel>
      <SidePanel
        open={panel === 'partner'}
        onClose={cancelPanel}
        label={t('reg.otherPartner')}
        width={480}
        head={<Text style={styles.panelTitle}>{t('reg.otherPartner').toUpperCase()}</Text>}
        footer={
          <View style={styles.inline}>
            <Button
              label={
                players[1].firstName
                  ? t('reg.chooseName', { name: players[1].firstName })
                  : t('reg.choose')
              }
              disabled={!players[1].licence || !players[1].lastName}
              onPress={() => setPanel(null)}
            />
            <Button label={t('common.cancel')} variant="discret" onPress={cancelPanel} />
          </View>
        }
      >
        <View style={styles.panelBody}>
          <PlayerFields
            title={t('reg.licenceFills')}
            code={code}
            value={players[1]}
            onChange={(v) => setPlayers(([first]) => [first, v])}
          />
          <Field
            label={t('reg.partnerEmail')}
            value={partnerEmail}
            onChangeText={setPartnerEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder={t('reg.partnerEmailHint')}
          />
          <Checkbox checked={addFavorite} onChange={setAddFavorite} label={t('reg.addFavorite')} />
        </View>
      </SidePanel>
    </>
  )

  if (desktop) {
    const fee = (event?.priceCents ?? 0) * (solo ? 1 : 2)
    return (
      <View style={desk.columns}>
        <ScrollView
          style={desk.main}
          contentContainerStyle={styles.deskMain}
          keyboardShouldPersistTaps="handled"
        >
          <Steps
            items={[
              t(solo ? 'reg.step.player' : 'reg.step.pair'),
              t('reg.step.payment'),
              t('reg.step.done'),
            ]}
            active={done ? (done.paymentDue ? 1 : 2) : 0}
            // Inscription envoyée : « Paire » rouvre le formulaire, « Paiement » la gestion
            onSelect={
              done
                ? (i) => {
                    if (i === 0) backToForm()
                    else if (i === 1 && done.paymentDue) setPanel('manage')
                  }
                : undefined
            }
          />
          {body}
        </ScrollView>
        <View style={desk.side}>
          <Text style={desk.h2}>{t('reg.summary')}</Text>
          <ListRow>
            <Label style={styles.grow}>
              {event
                ? `${t('reg.summaryLine', { event: t.label(event.label) })}${event.priceCents ? ` · ${solo ? '1' : '2'} × ${t.money(event.priceCents)}` : ''}`
                : t('reg.pickEvent')}
            </Label>
            <Label>{fee ? t.money(fee, { cents: true }) : '—'}</Label>
          </ListRow>
          <View style={styles.total}>
            <Text style={desk.h2}>{t('common.total')}</Text>
            <Text style={styles.totalValue}>
              {fee ? t.money(fee, { cents: true }) : t('common.free')}
            </Text>
          </View>
          {fee ? <Meta>{t('reg.basePrice')}</Meta> : null}
          {page?.tournament.refundPolicy ? <Meta>{page.tournament.refundPolicy}</Meta> : null}
          <View style={styles.grow} />
          {done ? null : submitButton}
        </View>
        {panels}
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>
      {panels}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  panelTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  panelBody: { gap: 14, padding: 20 },
  legalLink: { textDecorationLine: 'underline' },
  deskMain: { padding: 48, gap: 14, maxWidth: 900 },
  total: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  totalValue: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: colors.encre },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  section: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.encre,
    marginTop: 8,
  },
  block: { gap: 10, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingTop: 12 },
  inline: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, lineHeight: 22, color: colors.encre },
  bigTitle: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  rank: { fontFamily: fonts.display, fontSize: 120, lineHeight: 124, color: colors.piste },
  trap: { position: 'absolute', left: -10_000, width: 1, height: 1, opacity: 0 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
})
