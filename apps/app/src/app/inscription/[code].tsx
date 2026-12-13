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
import type { AvailabilitySlots, FavoritePartner, RegistrationPage } from '@padelja/shared'
import { type Href, Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { desk } from '@/components/Desk'
import { ManageRegistrationPanel } from '@/components/ManageRegistration'
import { MeCard, PartnerPicker } from '@/components/RegisterPair'
import { TournamentGone, useTournamentGone } from '@/components/TournamentGone'
import { useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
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
const SEXES: { value: Sex; label: string }[] = [
  { value: 'M', label: 'Homme' },
  { value: 'F', label: 'Femme' },
]
const empty = (sex: Sex): Player => ({
  licence: '',
  lastName: '',
  firstName: '',
  birthYear: '',
  ranking: '',
  sex,
})
const amount = (cents: number) =>
  `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
const euros = (cents: number) => (cents ? `${amount(cents)} par joueur` : '')
const MODES: { value: 'PAIR' | 'SOLO'; label: string }[] = [
  { value: 'PAIR', label: 'Avec un partenaire' },
  { value: 'SOLO', label: 'Seul' },
]
const day = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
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
        label="Licence FFT"
        value={value.licence}
        onChangeText={setLicence}
        keyboardType="number-pad"
      />
      {known ? <Meta>Joueur déjà venu au club : fiche remplie, vérifiez-la.</Meta> : null}
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Nom"
            value={value.lastName}
            onChangeText={set('lastName')}
            autoCapitalize="characters"
          />
        </View>
        <View style={styles.grow}>
          <Field label="Prénom" value={value.firstName} onChangeText={set('firstName')} />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Année de naissance"
            value={value.birthYear}
            onChangeText={set('birthYear')}
            keyboardType="number-pad"
            placeholder="1995"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label="Classement"
            value={value.ranking}
            onChangeText={set('ranking')}
            keyboardType="number-pad"
            placeholder="NC"
          />
        </View>
      </View>
      <Choices options={SEXES} value={value.sex} onChange={(sex) => onChange({ ...value, sex })} />
    </View>
  )
}

/**
 * Inscription d'une paire en ligne, sans compte (PJA-53) : épreuve, deux licences, contact du
 * capitaine. La confirmation donne le lien de gestion (aussi envoyé par e-mail).
 */
export default function InscriptionPage() {
  const { code } = useLocalSearchParams<{ code: string }>()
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
          ? 'Envoi…'
          : replaceToken
            ? 'Enregistrer les modifications'
            : !event || event.freeSpots
              ? 'S’inscrire'
              : 'S’inscrire en liste d’attente'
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
              ? 'En liste d’attente'
              : done?.status === 'SOLO'
                ? 'Inscrit seul'
                : 'S’inscrire'}
          </Text>
        </>
      ) : null}

      {done ? (
        <View style={styles.block}>
          {done.status === 'WAITLIST' ? (
            <View style={styles.rankRow}>
              <Text style={styles.rank}>{done.waitlistRank ?? '?'}</Text>
              <Text style={[styles.big, styles.grow]}>
                Le tableau est complet. Vous êtes{' '}
                {done.waitlistRank === 1 ? '1er' : `${done.waitlistRank ?? '?'}e`} de la liste
                d’attente.
              </Text>
            </View>
          ) : (
            <Text style={styles.bigTitle}>
              {done.status === 'SOLO' ? 'En attente d’un partenaire' : 'Inscription enregistrée'}
            </Text>
          )}
          <Meta>
            {done.status === 'WAITLIST'
              ? 'L’épreuve est complète : tu seras prévenu si une place se libère.'
              : done.status === 'SOLO'
                ? 'Le juge-arbitre forme les paires avec les joueurs inscrits seuls. Tu reçois un e-mail dès que ton partenaire est trouvé, avec le lien pour payer ta part.'
                : done.paymentDue
                  ? 'Ta place est réservée. Chaque joueur règle sa part (ou tu paies pour les deux) : la place est confirmée quand les deux parts sont payées.'
                  : 'Un e-mail de confirmation part au capitaine.'}{' '}
            Garde ce lien pour modifier ton contact ou te désister :
          </Meta>
          {done.paymentDue ? (
            <Button label="Payer ma part →" onPress={() => setPanel('manage')} />
          ) : null}
          <Text accessibilityRole="link" onPress={() => setPanel('manage')} style={styles.link}>
            Gérer mon inscription
          </Text>
          <Text accessibilityRole="link" onPress={backToForm} style={styles.link}>
            Modifier la paire
          </Text>
          <Link
            href={{ pathname: '/t/[code]', params: { code: code.toUpperCase() } }}
            style={styles.link}
          >
            Page du tournoi
          </Link>
        </View>
      ) : page ? (
        <>
          {page.tournament.refundPolicy ? <Meta>{page.tournament.refundPolicy}</Meta> : null}
          <Text style={styles.section}>ÉPREUVE</Text>
          <ChoiceList
            options={page.events.map((e) => ({
              value: e.id,
              title: `${e.label} · ${
                e.freeSpots
                  ? `${e.freeSpots} place${e.freeSpots > 1 ? 's' : ''}`
                  : `complet, ${e.waitlist} en attente`
              }`,
              detail: `${
                !e.open
                  ? 'Inscriptions closes'
                  : e.closesAt
                    ? `Jusqu’au ${day(e.closesAt)}`
                    : 'Inscriptions ouvertes'
              }${e.priceCents ? ` · ${euros(e.priceCents)}` : ''}${
                e.cutAt ? ` · cut le ${day(e.cutAt)}, paires retenues au poids` : ''
              }`,
            }))}
            value={eventId ?? ''}
            onChange={(id) => {
              const e = page.events.find((x) => x.id === id)
              if (!e?.open) return
              setEventId(e.id)
              // Sexe proposé selon l'épreuve : Dames, Messieurs, Mixte (un homme, une femme)
              const a: Sex = e.gender === 'WOMEN' ? 'F' : 'M'
              const b: Sex = e.gender === 'MEN' ? 'M' : 'F'
              setPlayers(([p, q]) => [
                { ...p, sex: a },
                { ...q, sex: b },
              ])
            }}
          />

          {event ? (
            <>
              <Text style={styles.section}>INSCRIPTION</Text>
              <Choices options={MODES} value={mode} onChange={setMode} />
              {event.solos ? (
                <Meta>
                  {event.solos} joueur{event.solos > 1 ? 's' : ''} inscrit
                  {event.solos > 1 ? 's' : ''} seul{event.solos > 1 ? 's' : ''} cherche
                  {event.solos > 1 ? 'nt' : ''} un partenaire.
                </Meta>
              ) : null}
              {event.priceCents ? (
                <Meta>
                  {euros(event.priceCents)}
                  {event.rates.length
                    ? ` · ${event.rates.map((r) => `${r.label} ${amount(r.priceCents)}`).join(' · ')} (appliqué selon la licence, vérifié par le JA)`
                    : ''}
                  . Chaque joueur paie sa part.
                </Meta>
              ) : null}
              {account ? (
                <>
                  <Text style={styles.section}>MOI</Text>
                  <MeCard
                    me={players[0]}
                    phone={phone}
                    onChange={(me) => setPlayers(([, second]) => [me, second])}
                    onPhone={setPhone}
                    onEdit={() => openPanel('me')}
                  />
                  {solo ? null : (
                    <>
                      <Text style={styles.section}>MON PARTENAIRE</Text>
                      {partners.length ? (
                        <PartnerPicker
                          partners={partners}
                          selected={players[1].licence}
                          me={players[0]}
                          gender={event.gender}
                          eventLabel={event.label}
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
                            title="SON IDENTITÉ"
                            code={code}
                            value={players[1]}
                            onChange={(v) => setPlayers(([first]) => [first, v])}
                          />
                          <Field
                            label="Son e-mail (facultatif)"
                            value={partnerEmail}
                            onChangeText={setPartnerEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            placeholder="Il reçoit le lien pour payer sa part"
                          />
                        </>
                      )}
                      {partners.length &&
                      players[1].licence &&
                      !partners.some((f) => f.licence === players[1].licence) ? (
                        <Meta>
                          Partenaire choisi : {players[1].firstName} {players[1].lastName} (
                          {players[1].licence}).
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
                    title={i ? 'TON PARTENAIRE' : 'TOI'}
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
                  <Kicker>{solo ? 'CONTACT' : 'CAPITAINE'}</Kicker>
                  <Field
                    label="E-mail"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  {solo ? null : (
                    <Field
                      label="E-mail du joueur 2 (facultatif)"
                      value={partnerEmail}
                      onChangeText={setPartnerEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholder="Il reçoit le lien pour payer sa part"
                    />
                  )}
                  <Field
                    label="Mobile"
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
                  Vos données servent uniquement à ce tournoi et sont anonymisées après 24 mois (
                  <Link
                    href={`${SITE_URL}/confidentialite` as Href}
                    target="_blank"
                    style={styles.legalLink}
                  >
                    en savoir plus
                  </Link>
                  ).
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
        label="Mes infos"
        width={480}
        head={<Text style={styles.panelTitle}>MES INFOS</Text>}
        footer={
          <View style={styles.inline}>
            <Button label="Valider" onPress={validateMe} />
            <Button label="Annuler" variant="discret" onPress={cancelPanel} />
          </View>
        }
      >
        <View style={styles.panelBody}>
          <PlayerFields
            title="MOI"
            code={code}
            value={players[0]}
            onChange={(v) => setPlayers(([, second]) => [v, second])}
          />
          <Field
            label="Mobile (convocations)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Checkbox
            checked={saveProfile}
            onChange={setSaveProfile}
            label="Enregistrer aussi dans mon profil"
            detail="Décoché : ne change que cette inscription."
          />
        </View>
      </SidePanel>
      <SidePanel
        open={panel === 'partner'}
        onClose={cancelPanel}
        label="Autre partenaire"
        width={480}
        head={<Text style={styles.panelTitle}>AUTRE PARTENAIRE</Text>}
        footer={
          <View style={styles.inline}>
            <Button
              label={players[1].firstName ? `Choisir ${players[1].firstName}` : 'Choisir'}
              disabled={!players[1].licence || !players[1].lastName}
              onPress={() => setPanel(null)}
            />
            <Button label="Annuler" variant="discret" onPress={cancelPanel} />
          </View>
        }
      >
        <View style={styles.panelBody}>
          <PlayerFields
            title="SA LICENCE REMPLIT SA FICHE"
            code={code}
            value={players[1]}
            onChange={(v) => setPlayers(([first]) => [first, v])}
          />
          <Field
            label="Son e-mail (facultatif)"
            value={partnerEmail}
            onChangeText={setPartnerEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="Il reçoit le lien pour payer sa part"
          />
          <Checkbox
            checked={addFavorite}
            onChange={setAddFavorite}
            label="Ajouter à mes partenaires favoris"
          />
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
            items={[solo ? 'Joueur' : 'Paire', 'Paiement', 'Confirmation']}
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
          <Text style={desk.h2}>Récapitulatif</Text>
          <ListRow>
            <Label style={styles.grow}>
              {event
                ? `Inscription ${event.label}${event.priceCents ? ` · ${solo ? '1' : '2'} × ${amount(event.priceCents)}` : ''}`
                : 'Choisis une épreuve'}
            </Label>
            <Label>
              {fee ? `${(fee / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €` : '—'}
            </Label>
          </ListRow>
          <View style={styles.total}>
            <Text style={desk.h2}>Total</Text>
            <Text style={styles.totalValue}>
              {fee
                ? `${(fee / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`
                : 'Gratuit'}
            </Text>
          </View>
          {fee ? (
            <Meta>
              Prix de base par joueur, hors frais de service. Un tarif réduit (membre du club,
              jeune) s’applique à la part du joueur concerné.
            </Meta>
          ) : null}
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
