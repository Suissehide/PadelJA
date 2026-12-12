import {
  Button,
  Choices,
  colors,
  ErrorText,
  Field,
  fonts,
  Header,
  Kicker,
  Label,
  ListRow,
  Meta,
  rules,
  SectionTitle,
  Status,
  Title,
} from '@padelja/design-system'
import { womanInMenRanking } from '@padelja/fft-rules'
import type {
  AgeGroup,
  AvailabilitySlots,
  ClubPlayer,
  EventRegistrations,
  ManualStatus,
  RegistrationDetail,
  TournamentDetail,
} from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { CutSettings } from '@/components/CutSettings'
import {
  type Column,
  DeskButton,
  Tag as DeskTag,
  desk,
  TableHead,
  TableRow,
} from '@/components/Desk'
import {
  ColorPicker,
  type Tag,
  TagChips,
  type TagColor,
  TagEditor,
} from '@/components/RegistrationTags'
import { EventSwitch, PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'

type Sex = 'M' | 'F'
type PlayerForm = {
  licence: string
  lastName: string
  firstName: string
  ranking: string
  email: string
  phone: string
  sex: Sex
}
const GENDER = { MEN: 'MESSIEURS', WOMEN: 'DAMES', MIXED: 'MIXTE' } as const
const STATUSES: { value: ManualStatus; label: string }[] = [
  { value: 'CONFIRMED', label: 'Titulaire' },
  { value: 'QUALIFYING', label: 'Qualif.' },
  { value: 'WILDCARD', label: 'WC' },
  { value: 'WAITLIST', label: 'Attente' },
]
const SEXES: { value: Sex; label: string }[] = [
  { value: 'M', label: 'H' },
  { value: 'F', label: 'F' },
]
const NAME_SHOWN: { value: 'show' | 'hide'; label: string }[] = [
  { value: 'show', label: 'Affiché' },
  { value: 'hide', label: 'Joueur masqué' },
]

const euros = (c: number) =>
  (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

const WAITLIST_ORDERS: { value: 'DATE' | 'WEIGHT'; label: string }[] = [
  { value: 'DATE', label: 'Date d’inscription' },
  { value: 'WEIGHT', label: 'Poids de paire' },
]

const tag = (r: RegistrationDetail) =>
  r.status === 'WILDCARD'
    ? `WC${r.wildcardNumber ?? ''}`
    : r.status === 'WAITLIST'
      ? `LA${r.waitlistRank ?? ''}`
      : r.status === 'QUALIFYING'
        ? 'Q'
        : r.status === 'WITHDRAWN'
          ? 'DÉS.'
          : r.status === 'PENDING_VALIDATION'
            ? 'À VAL.'
            : r.offerExpiresAt
              ? 'OFFRE'
              : 'TIT.'

const empty = (sex: Sex): PlayerForm => ({
  licence: '',
  lastName: '',
  firstName: '',
  ranking: '',
  email: '',
  phone: '',
  sex,
})
const toInput = (p: PlayerForm) => ({
  licence: p.licence,
  lastName: p.lastName,
  firstName: p.firstName,
  sex: p.sex,
  ranking: p.ranking ? Number(p.ranking) : null,
  email: p.email.trim() || null,
  phone: p.phone.trim() || null,
})

/** Joueurs du carnet du club dont le nom, le prénom ou la licence contient la recherche. */
function searchBook(book: ClubPlayer[], query: string) {
  const q = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (q.length < 2) return []
  const norm = (x: string) =>
    x
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  return book
    .filter((p) =>
      q.split(/\s+/).every((w) => norm(`${p.lastName} ${p.firstName} ${p.licence}`).includes(w)),
    )
    .slice(0, 5)
}

const fromBook = (p: ClubPlayer, licence = p.licence): PlayerForm => ({
  licence,
  lastName: p.lastName,
  firstName: p.firstName,
  ranking: p.ranking ? String(p.ranking) : '',
  email: p.email ?? '',
  phone: p.phone ?? '',
  sex: p.sex,
})

function PlayerFields({
  title,
  value,
  onChange,
  book,
}: {
  title: string
  value: PlayerForm
  onChange: (p: PlayerForm) => void
  book: ClubPlayer[]
}) {
  const set = (k: keyof PlayerForm) => (v: string) => onChange({ ...value, [k]: v })
  const [query, setQuery] = useState('')
  const found = searchBook(book, query)
  return (
    <View style={styles.playerForm}>
      <Meta>{title}</Meta>
      {book.length ? (
        <>
          <Field
            label="Carnet du club (nom ou licence)"
            value={query}
            onChangeText={setQuery}
            placeholder="Ex. Mercier ou 1234567"
            autoCorrect={false}
          />
          {found.map((p) => (
            <Pressable
              key={p.licence}
              accessibilityRole="button"
              onPress={() => {
                onChange(fromBook(p))
                setQuery('')
              }}
              style={styles.bookRow}
            >
              <Label style={styles.grow}>
                {p.lastName.toUpperCase()} {p.firstName}
              </Label>
              <Meta>
                {p.licence}
                {p.ranking ? ` · ${p.ranking}e` : ' · NC'}
              </Meta>
            </Pressable>
          ))}
          {query.trim().length >= 2 && !found.length ? (
            <Meta>Personne dans le carnet : saisis le joueur ci-dessous.</Meta>
          ) : null}
        </>
      ) : null}
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Licence"
            value={value.licence}
            onChangeText={(licence) => {
              // Licence déjà au carnet (joueur déjà venu au club) : la fiche se remplit d'elle-même
              const digits = licence.replace(/\D/g, '')
              const p = digits.length >= 7 && book.find((b) => b.licence.endsWith(digits))
              onChange(p ? fromBook(p, licence) : { ...value, licence })
            }}
            keyboardType="number-pad"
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
            label="E-mail (convocations)"
            value={value.email}
            onChangeText={set('email')}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label="Mobile"
            value={value.phone}
            onChangeText={set('phone')}
            keyboardType="phone-pad"
          />
        </View>
      </View>
      <Choices options={SEXES} value={value.sex} onChange={(sex) => onChange({ ...value, sex })} />
    </View>
  )
}

/** Paires d'une épreuve : ajout, WC numérotées, attente, places bloquées, désistement, liste imprimable. */
export default function EventScreen() {
  const { id, tournamentId, vue } = useLocalSearchParams<{
    id: string
    tournamentId: string
    vue?: string
  }>()
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [list, setList] = useState<EventRegistrations | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [tagFilter, setTagFilter] = useState<TagColor | null>(null)
  const [edit, setEdit] = useState<PlayerForm[]>([])
  const [status, setStatus] = useState<ManualStatus>('CONFIRMED')
  const [pair, setPair] = useState<PlayerForm[]>([empty('M'), empty('M')])
  const [book, setBook] = useState<ClubPlayer[]>([])
  const [error, setError] = useState<string | null>(null)
  const [nc, setNc] = useState({ men: '', women: '' })
  const [swap, setSwap] = useState({ with: '', reason: '' })
  const [deadline, setDeadline] = useState('')
  const [minWeight, setMinWeight] = useState('')
  const [offerHours, setOfferHours] = useState('24')
  const [refusal, setRefusal] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [refusing, setRefusing] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // Présence (pointage du jour J) et reste à payer, pour le tableau des paires sur ordinateur
  const [presence, setPresence] = useState<Map<string, boolean>>(new Map())
  const [due, setDue] = useState<Map<string, number>>(new Map())
  const desktop = useDesktop()
  const path = { tournamentId, eventId: id }
  const event = tournament?.events.find((e) => e.id === id)

  const load = useCallback(async () => {
    const [t, regs, conv, pay] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
        params: { path: { tournamentId, eventId: id } },
      }),
      api.GET('/tournaments/{tournamentId}/convocations', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/payments/summary', {
        params: { path: { tournamentId } },
      }),
    ])
    if (t.data) setTournament(t.data)
    setPresence(new Map((conv.data?.teams ?? []).map((c) => [c.teamId, !!c.checkedInAt])))
    setDue(new Map((pay.data?.pairs ?? []).map((p) => [p.registrationId, p.remainingCents])))
    if (regs.data) setList(regs.data)
    else setError(errorMessage(regs.error))
  }, [tournamentId, id])

  useEffect(() => {
    load()
  }, [load])
  // Carnet du club : joueurs déjà inscrits dans ses tournois, pour remplir une paire en deux clics
  const clubId = tournament?.clubId
  useEffect(() => {
    if (clubId)
      api
        .GET('/clubs/{clubId}/players', { params: { path: { clubId } } })
        .then(({ data }) => setBook(data ?? []))
  }, [clubId])

  useEffect(() => {
    if (!event) return
    const at = event.registrationClosesAt ? new Date(event.registrationClosesAt) : null
    // Affichée à l'heure locale, au format saisi (« 2027-03-01 23:59 »)
    setDeadline(at ? at.toLocaleString('sv-SE').slice(0, 16) : '')
    setMinWeight(event.minPairWeight ? String(event.minPairWeight) : '')
    setOfferHours(String(event.offerHours))
    const s: Sex = event.gender === 'WOMEN' ? 'F' : 'M'
    setPair([empty(s), empty(event.gender === 'MIXED' ? 'F' : s)])
  }, [event])

  /** Chaque action renvoie la liste à jour, ou une erreur affichée telle quelle. */
  const apply = (res: { data?: EventRegistrations; error?: unknown }) => {
    if (res.data) {
      setList(res.data)
      setError(null)
      return true
    }
    setError(errorMessage(res.error))
    return false
  }

  async function add() {
    const ok = apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations', {
        params: { path },
        body: { status, players: [toInput(pair[0] as PlayerForm), toInput(pair[1] as PlayerForm)] },
      }),
    )
    if (ok && event) setPair(pair.map((p) => empty(p.sex)))
  }

  const toggle = (r: RegistrationDetail) => {
    setOpen(open === r.id ? null : r.id)
    setEdit(
      r.players.map((p) => ({
        licence: p.licence,
        lastName: p.lastName,
        firstName: p.firstName,
        ranking: p.ranking ? String(p.ranking) : '',
        email: p.email ?? '',
        phone: p.phone ?? '',
        sex: p.sex,
      })),
    )
  }

  const setRegStatus = async (registrationId: string, s: ManualStatus) =>
    apply(
      await api.POST(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/status',
        {
          params: { path: { ...path, registrationId } },
          body: { status: s },
        },
      ),
    )

  /** Inscription « à valider » : acceptée (titulaire ou attente selon les places) ou refusée. */
  const decide = async (registrationId: string, accept: boolean) => {
    apply(
      await api.POST(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/decision',
        {
          params: { path: { ...path, registrationId } },
          body: { accept, message: accept ? '' : refusal },
        },
      ),
    )
    setRefusal('')
  }

  /** Remboursement en un clic (total), ou partiel si un montant est saisi (PJA-57). */
  const refund = async (paymentId: string) => {
    const cents = Math.round(Number(refundAmount.replace(',', '.')) * 100)
    const { error: failure } = await api.POST(
      '/tournaments/{tournamentId}/payments/{paymentId}/refund',
      {
        params: { path: { tournamentId, paymentId } },
        body: {
          amountCents: cents > 0 ? cents : undefined,
          reason: 'Remboursement par le juge-arbitre',
        },
      },
    )
    setError(failure ? errorMessage(failure) : null)
    setRefundAmount('')
    load()
  }

  /** Annulation de l'épreuve : toutes les paires retirées, remboursées et prévenues. */
  const cancelEvent = async () => {
    const { data, error: failure } = await api.POST(
      '/tournaments/{tournamentId}/events/{eventId}/cancel',
      { params: { path } },
    )
    setCancelling(false)
    setError(failure ? errorMessage(failure) : null)
    if (data)
      setError(`Épreuve annulée : ${data.withdrawn} paires retirées, ${data.refunded} remboursées`)
    load()
  }

  const withdraw = async (registrationId: string) =>
    apply(
      await api.POST(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/withdraw',
        {
          params: { path: { ...path, registrationId } },
          body: { promote: true },
        },
      ),
    )

  /** Opposition du joueur à l'affichage public de son nom, à tout moment (page publique, TV, impressions). */
  const setHideName = async (registrationId: string, position: 1 | 2, hideName: boolean) =>
    apply(
      await api.PUT(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/players/{position}/hide-name',
        { params: { path: { ...path, registrationId, position } }, body: { hideName } },
      ),
    )

  // Enregistrement différé : la saisie déclenche un PUT 800 ms après la dernière frappe
  const slotTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const setSlots = (registrationId: string, availabilitySlots: AvailabilitySlots) => {
    if (slotTimer.current) clearTimeout(slotTimer.current)
    slotTimer.current = setTimeout(
      async () =>
        apply(
          await api.PUT(
            '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/availability',
            { params: { path: { ...path, registrationId } }, body: { availabilitySlots } },
          ),
        ),
      800,
    )
  }

  const setTags = async (registrationId: string, tags: Tag[]) =>
    apply(
      await api.PUT(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/tags',
        {
          params: { path: { ...path, registrationId } },
          body: { tags },
        },
      ),
    )

  const savePlayer = async (registrationId: string, position: 1 | 2) =>
    apply(
      await api.PUT(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/players/{position}',
        {
          params: { path: { ...path, registrationId, position } },
          body: toInput(edit[position - 1] as PlayerForm),
        },
      ),
    )

  async function forfeit(teamId: string, justified: boolean) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/forfeit', {
      params: { path },
      body: { teamId, justified },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    load()
  }

  async function seed() {
    apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations/seeding', {
        params: { path },
        body: { ncRankMen: Number(nc.men), ncRankWomen: Number(nc.women || nc.men) },
      }),
    )
  }

  async function swapWith(r: RegistrationDetail) {
    const other = list?.registrations.find((x) => x.seed === Number(swap.with))
    if (!other) return setError(`Aucune paire au rang ${swap.with}`)
    const ok = apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations/seeding/swap', {
        params: { path },
        body: { a: r.id, b: other.id, reason: swap.reason },
      }),
    )
    if (ok) setSwap({ with: '', reason: '' })
  }

  /** Date limite des inscriptions en ligne, saisie à l'heure du téléphone (« 2027-03-01 23:59 »). */
  async function saveDeadline() {
    const value = deadline.trim()
    const date = value ? new Date(value.replace(' ', 'T')) : null
    if (date && Number.isNaN(date.getTime()))
      return setError('Date limite : format AAAA-MM-JJ HH:MM')
    const { error: failure } = await api.PATCH('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path },
      body: {
        registrationClosesAt: date?.toISOString() ?? null,
        minPairWeight: Number(minWeight) || null,
        offerHours: Math.min(168, Math.max(0, Number(offerHours) || 0)),
      },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  async function block(delta: number) {
    if (!list) return
    const { error: failure } = await api.PATCH('/tournaments/{tournamentId}/events/{eventId}', {
      params: { path },
      body: { blockedSpots: Math.max(0, list.blockedSpots + delta) },
    })
    setError(failure ? errorMessage(failure) : null)
    load()
  }

  if (!list || !event)
    return (
      <SafeAreaView style={styles.page}>
        <Meta style={styles.content}>{error ?? 'Chargement…'}</Meta>
      </SafeAreaView>
    )

  const active = list.registrations.filter(
    (r) =>
      r.status !== 'WITHDRAWN' &&
      r.status !== 'PENDING_VALIDATION' &&
      (!tagFilter || r.tags.some((t) => t.color === tagFilter)),
  )
  const pending = list.registrations.filter((r) => r.status === 'PENDING_VALIDATION')
  const withdrawn = list.registrations.filter((r) => r.status === 'WITHDRAWN')
  const count = (s: string) => active.filter((r) => r.status === s).length

  const panel = (r: RegistrationDetail) => (
    <View style={styles.panel}>
      <TagEditor tags={r.tags} onChange={(tags) => setTags(r.id, tags)} />
      <AvailabilityEditor value={r.availabilitySlots} onChange={(v) => setSlots(r.id, v)} />
      <Choices
        options={STATUSES}
        value={r.status as ManualStatus}
        onChange={(s) => setRegStatus(r.id, s)}
      />
      {r.contactEmail || r.contactPhone ? (
        <Meta>
          Inscrite en ligne · capitaine {r.contactEmail ?? ''} {r.contactPhone ?? ''}
          {r.availability ? ` · ${r.availability}` : ''}
        </Meta>
      ) : null}
      {r.players.map((p, i) => (
        <View key={`${p.id}-name`} style={styles.inline}>
          <Meta style={styles.grow}>
            {p.lastName} {p.firstName} : nom en public
          </Meta>
          <Choices
            options={NAME_SHOWN}
            value={p.hideName ? 'hide' : 'show'}
            onChange={(v) => setHideName(r.id, i === 0 ? 1 : 2, v === 'hide')}
          />
        </View>
      ))}
      {edit.map((p, i) => (
        <View key={`${r.id}-${i === 0 ? 'a' : 'b'}`}>
          <PlayerFields
            title={`JOUEUR ${i + 1} (une autre licence = changement de partenaire)`}
            book={book}
            value={p}
            onChange={(v) => setEdit(edit.map((x, j) => (j === i ? v : x)))}
          />
          <Button
            label={`Enregistrer le joueur ${i + 1}`}
            variant="contour"
            onPress={() => savePlayer(r.id, i === 0 ? 1 : 2)}
          />
        </View>
      ))}
      {r.seed ? (
        <View style={styles.inline}>
          <View style={styles.small}>
            <Field
              label="Échanger avec le n°"
              value={swap.with}
              onChangeText={(v) => setSwap({ ...swap, with: v })}
              keyboardType="number-pad"
            />
          </View>
          <View style={styles.grow}>
            <Field
              label="Motif"
              value={swap.reason}
              onChangeText={(v) => setSwap({ ...swap, reason: v })}
            />
          </View>
          <Button label="Échanger" variant="contour" onPress={() => swapWith(r)} />
        </View>
      ) : null}
      {r.payments.map((pay) => (
        <View key={pay.id} style={styles.inline}>
          <Meta style={styles.grow}>
            Payé en ligne {euros(pay.amountCents)}
            {pay.refundedCents ? ` · remboursé ${euros(pay.refundedCents)}` : ''}
            {pay.status === 'DISPUTED' ? ' · LITIGE' : ''}
          </Meta>
          {pay.refundedCents < pay.amountCents && pay.status !== 'DISPUTED' ? (
            <>
              <View style={styles.small}>
                <Field
                  label="Montant (vide = tout)"
                  value={refundAmount}
                  onChangeText={setRefundAmount}
                  keyboardType="decimal-pad"
                />
              </View>
              <Button label="Rembourser" variant="contour" onPress={() => refund(pay.id)} />
            </>
          ) : null}
        </View>
      ))}
      <Button label="Désister la paire" variant="discret" onPress={() => withdraw(r.id)} />
      {r.forfeited ? (
        <Meta>Forfait déclaré : W.O. sur la suite de l’épreuve.</Meta>
      ) : (
        <View style={styles.inline}>
          <Button
            label="Forfait justifié"
            variant="discret"
            onPress={() => forfeit(r.teamId, true)}
          />
          <Button
            label="Forfait non justifié"
            variant="discret"
            onPress={() => forfeit(r.teamId, false)}
          />
        </View>
      )}
    </View>
  )
  const settings = (
    <>
      {error ? <ErrorText>{error}</ErrorText> : null}

      <View style={styles.inline}>
        <SectionTitle style={styles.grow}>PLACES BLOQUÉES : {list.blockedSpots}</SectionTitle>
        <Button
          label="−"
          variant="contour"
          onPress={() => block(-1)}
          disabled={!list.blockedSpots}
        />
        <Button label="+" variant="contour" onPress={() => block(1)} />
      </View>

      <SectionTitle>INSCRIPTION EN LIGNE</SectionTitle>
      <Meta>
        Lien à partager : /inscription/{tournament?.code} · ouvert quand le tournoi est en «
        inscriptions ouvertes ».
      </Meta>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Date limite (vide = jusqu’à la clôture)"
            value={deadline}
            onChangeText={setDeadline}
            placeholder="2027-03-01 23:59"
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Poids minimum de paire (plus forte = à valider)"
            value={minWeight}
            onChangeText={setMinWeight}
            keyboardType="number-pad"
            placeholder="Aucun"
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Délai pour confirmer une place libérée, en heures (0 = directe)"
            value={offerHours}
            onChangeText={setOfferHours}
            keyboardType="number-pad"
          />
        </View>
        <Button label="Enregistrer" variant="contour" onPress={saveDeadline} />
      </View>

      <View style={styles.inline}>
        <Meta style={styles.grow}>Ordre de la liste d’attente</Meta>
        <Choices
          options={WAITLIST_ORDERS}
          value={event?.waitlistOrder ?? 'DATE'}
          onChange={async (waitlistOrder) => {
            const { error: failure } = await api.PATCH(
              '/tournaments/{tournamentId}/events/{eventId}',
              { params: { path }, body: { waitlistOrder } },
            )
            setError(failure ? errorMessage(failure) : null)
            load()
          }}
        />
      </View>

      <SectionTitle>CUT · SÉLECTION AU POIDS</SectionTitle>
      <CutSettings
        tournamentId={tournamentId}
        eventId={id}
        category={event.category}
        startsOn={tournament?.startsOn ?? ''}
        list={list}
        onChange={load}
      />

      <SectionTitle>ORDRE D’ENTRÉE ET TÊTES DE SÉRIE</SectionTitle>
      <Meta>
        {list.drawSeed
          ? `Calculé le ${new Date(list.seededAt ?? '').toLocaleString('fr-FR')} · graine ${list.drawSeed} (rejouable)`
          : 'Pas encore calculé. Rangs des non-classés : indiqués par MOJA.'}
      </Meta>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Rang NC Messieurs"
            value={nc.men}
            onChangeText={(v) => setNc({ ...nc, men: v })}
            keyboardType="number-pad"
            placeholder="13026"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label="Rang NC Dames"
            value={nc.women}
            onChangeText={(v) => setNc({ ...nc, women: v })}
            keyboardType="number-pad"
            placeholder="4501"
          />
        </View>
        <Button label="Calculer" variant="contour" onPress={seed} disabled={!nc.men} />
      </View>

      <View style={styles.inline}>
        <View style={styles.grow}>
          <Button
            label={event.drawFormat ? `Formule : ${event.drawFormat}` : 'Choisir la formule'}
            variant="contour"
            onPress={() => router.push({ pathname: '/formule/[id]', params: { id, tournamentId } })}
          />
        </View>
        <View style={styles.grow}>
          <Button
            label="Tableau"
            variant="contour"
            onPress={() => router.push({ pathname: '/tableau/[id]', params: { id, tournamentId } })}
          />
        </View>
        <View style={styles.grow}>
          <Button
            label="Poules"
            variant="contour"
            onPress={() => router.push({ pathname: '/poules/[id]', params: { id, tournamentId } })}
          />
        </View>
        <View style={styles.grow}>
          <Button
            label="Imprimer"
            variant="contour"
            onPress={() =>
              router.push({ pathname: '/impression/[id]', params: { id, tournamentId } })
            }
          />
        </View>
      </View>
    </>
  )
  const pendingBlock = (
    <>
      {pending.length ? <SectionTitle>À VALIDER</SectionTitle> : null}
      {pending.map((r) => (
        <View key={`${r.id}-pending`} style={styles.panel}>
          {r.players.map((p) => (
            <Text key={p.id} style={styles.name}>
              {p.lastName} {p.firstName} <Meta>· {p.ranking ?? 'NC'}</Meta>
            </Text>
          ))}
          {r.validationReasons.map((reason) => (
            <Meta key={reason}>▲ {reason}</Meta>
          ))}
          <Field
            label="Message au capitaine si refus (facultatif)"
            value={refusal}
            onChangeText={setRefusal}
          />
          <View style={styles.inline}>
            <Button label="Valider" onPress={() => decide(r.id, true)} />
            <Button label="Refuser" variant="contour" onPress={() => decide(r.id, false)} />
          </View>
        </View>
      ))}
    </>
  )
  const addBlock = (
    <>
      {desktop ? (
        <Text style={desk.h2}>Ajouter une paire</Text>
      ) : (
        <SectionTitle>AJOUTER UNE PAIRE</SectionTitle>
      )}
      <Choices options={STATUSES} value={status} onChange={setStatus} />
      {pair.map((p, i) => (
        <PlayerFields
          key={i === 0 ? 'a' : 'b'}
          title={`JOUEUR ${i + 1}`}
          book={book}
          value={p}
          onChange={(v) => setPair(pair.map((x, j) => (j === i ? v : x)))}
        />
      ))}
      <Button label="Ajouter la paire" arrow onPress={add} />
    </>
  )
  const tailBlock = (
    <>
      {Platform.OS === 'web' ? (
        <Button label="Imprimer la liste" variant="contour" onPress={() => window.print()} />
      ) : null}
      {cancelling ? (
        <View style={styles.inline}>
          <Button label="Confirmer l’annulation et rembourser" onPress={cancelEvent} />
          <Button label="Garder l’épreuve" variant="discret" onPress={() => setCancelling(false)} />
        </View>
      ) : (
        <Button label="Annuler l’épreuve" variant="discret" onPress={() => setCancelling(true)} />
      )}
    </>
  )

  const short = `${event.category} ${GENDER[event.gender]}`
  const switcher = (v?: string) =>
    tournament ? (
      <EventSwitch
        events={tournament.events}
        current={id}
        href={(e) => ({ pathname: '/epreuve/[id]', params: { id: e, tournamentId, vue: v } })}
      />
    ) : null
  const names = (r: RegistrationDetail) => r.players.map((p) => p.lastName).join(' / ')

  if (desktop && vue === 'inscriptions') {
    const waitlist = active
      .filter((r) => r.status === 'WAITLIST')
      .sort((a, b) => (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0))
    const confirmed = list.maxTeams - list.blockedSpots - list.freeSpots
    const link = `${Platform.OS === 'web' ? window.location.origin : ''}/inscription/${tournament?.code ?? ''}`
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${short} · ${confirmed}/${list.maxTeams} places · ${pending.length} à valider · ${waitlist.length} en attente`}
          title="Inscriptions"
        >
          {switcher('inscriptions')}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {error ? <ErrorText style={styles.deskNote}>{error}</ErrorText> : null}
            <Text style={styles.bar}>À VALIDER · {pending.length}</Text>
            {pending.map((r) => {
              const paid = r.payments.reduce((n, p) => n + p.amountCents - p.refundedCents, 0)
              return (
                <View key={r.id} style={styles.pendingRow}>
                  <View style={styles.pendingHead}>
                    <View style={styles.grow}>
                      <Text style={desk.pair}>{names(r)}</Text>
                      <Text style={desk.body}>
                        {r.contactEmail ? 'Inscrits en ligne' : 'Inscrits par le club'} ·{' '}
                        {paid ? `payé ${euros(paid)}` : 'paiement sur place'}
                      </Text>
                    </View>
                    <DeskButton label="Accepter" onPress={() => decide(r.id, true)} />
                    <DeskButton
                      label="Refuser"
                      tone="contour"
                      onPress={() => setRefusing(refusing === r.id ? null : r.id)}
                    />
                  </View>
                  <View style={styles.reasons}>
                    {r.validationReasons.map((reason) => (
                      <Status key={reason} status="retard" label={reason.toUpperCase()} />
                    ))}
                  </View>
                  {refusing === r.id ? (
                    <View style={styles.inline}>
                      <View style={styles.grow}>
                        <Field
                          label="Message au capitaine (facultatif)"
                          value={refusal}
                          onChangeText={setRefusal}
                        />
                      </View>
                      <DeskButton
                        label="Confirmer le refus"
                        onPress={() => {
                          decide(r.id, false)
                          setRefusing(null)
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              )
            })}
            {pending.length === 0 ? (
              <Text style={[desk.body, styles.deskNote]}>Aucune inscription à valider.</Text>
            ) : null}
            <Text style={[styles.bar, styles.barGap]}>
              LISTE D’ATTENTE · PROMOTION{' '}
              {event.waitlistOrder === 'WEIGHT' ? 'AU POIDS' : 'PAR DATE D’INSCRIPTION'}
            </Text>
            {waitlist.map((r) => (
              <View key={r.id} style={styles.waitRow}>
                <Text style={[desk.bigPiste, styles.rank]}>{r.waitlistRank ?? '—'}</Text>
                <Text style={[desk.pair, styles.grow]} numberOfLines={1}>
                  {names(r)}
                </Text>
                <Text style={[desk.body, styles.waitNote]}>
                  {r.offerExpiresAt
                    ? `Place proposée, réponse avant le ${new Date(r.offerExpiresAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                    : 'Prévenus si une place se libère'}
                </Text>
              </View>
            ))}
            {waitlist.length === 0 ? (
              <Text style={[desk.body, styles.deskNote]}>Personne en liste d’attente.</Text>
            ) : null}
            {withdrawn.length ? (
              <Meta style={styles.deskNote}>Désistées : {withdrawn.map(names).join(', ')}</Meta>
            ) : null}
            <View style={styles.deskSettings}>{settings}</View>
          </ScrollView>
          <View style={[desk.side, styles.deskSide]}>
            <ScrollView contentContainerStyle={styles.deskSideContent}>
              <Text style={desk.h2}>Règles de l’épreuve</Text>
              <View style={styles.rules}>
                {[
                  ['Catégorie', `${event.category} ${GENDER_LONG[event.gender]}`],
                  ['Âge', AGE_LABEL[event.ageGroup]],
                  ['Plafond', `${list.maxTeams} paires`],
                  [
                    'Clôture',
                    event.registrationClosesAt
                      ? new Date(event.registrationClosesAt).toLocaleString('fr-FR', {
                          weekday: 'long',
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'À la clôture du tournoi',
                  ],
                  ['Prix', event.priceCents ? `${euros(event.priceCents)} / paire` : 'Gratuit'],
                  ['Poids min.', event.minPairWeight ? String(event.minPairWeight) : 'Aucun'],
                ].map(([k, v]) => (
                  <View key={k} style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>{k}</Text>
                    <Text style={styles.ruleValue}>{v}</Text>
                  </View>
                ))}
              </View>
              <Text style={desk.body}>
                Une inscription qui ne passe pas un contrôle attend votre validation. Les autres
                sont acceptées dès le paiement.
              </Text>
            </ScrollView>
            <View style={styles.sideFoot}>
              {Platform.OS === 'web' ? (
                <DeskButton
                  label={copied ? 'Lien copié' : 'Partager le lien d’inscription'}
                  tone="piste"
                  onPress={() => {
                    navigator.clipboard?.writeText(link)
                    setCopied(true)
                  }}
                />
              ) : null}
            </View>
          </View>
        </View>
      </View>
    )
  }

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${short} · ${active.length} inscrites · ${list.freeSpots} places libres sur ${list.maxTeams}`}
          title="Paires"
        >
          {switcher()}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {error ? <ErrorText style={styles.deskNote}>{error}</ErrorText> : null}
            <TableHead columns={PAIR_COLUMNS} />
            {active.map((r) => {
              const here = presence.get(r.teamId)
              const left = due.get(r.id)
              return (
                <View key={r.id}>
                  <TableRow columns={PAIR_COLUMNS} onPress={() => toggle(r)}>
                    <Text style={desk.bigPiste}>
                      {r.seed ? String(r.seed).padStart(2, '0') : '—'}
                    </Text>
                    <View>
                      <Text style={desk.pair} numberOfLines={2}>
                        {names(r)}
                      </Text>
                      {r.tags.length ? <TagChips tags={r.tags} /> : null}
                    </View>
                    <Text style={desk.data}>{r.weight ?? '—'}</Text>
                    <Text style={desk.small} numberOfLines={1}>
                      {r.players.map((p) => p.licence).join(' · ')}
                    </Text>
                    {r.forfeited || r.status !== 'CONFIRMED' ? (
                      <DeskTag
                        label={r.forfeited ? 'Forfait' : tag(r)}
                        tone={r.forfeited ? 'late' : 'ok'}
                      />
                    ) : (
                      <Text style={[styles.presence, !here && styles.absent]}>
                        {here ? '● PRÉSENTE' : '○ ABSENTE'}
                      </Text>
                    )}
                    <Text style={styles.payState}>
                      {left === undefined ? '—' : left > 0 ? 'SUR PLACE' : 'PAYÉ'}
                    </Text>
                  </TableRow>
                  {open === r.id ? <View style={styles.deskPanel}>{panel(r)}</View> : null}
                </View>
              )
            })}
            <View style={styles.deskNote}>{tailBlock}</View>
          </ScrollView>
          <View style={[desk.side, styles.deskSide]}>
            <ScrollView contentContainerStyle={styles.deskSideContent}>
              {addBlock}
              {Platform.OS === 'web' ? (
                <DeskButton
                  label="Imprimer la liste"
                  tone="contour"
                  onPress={() => window.print()}
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>{tournament?.name.toUpperCase()}</Kicker>
          <Title>
            {event.category} {GENDER[event.gender]}
          </Title>
          <Meta>
            {count('CONFIRMED')} TITULAIRES · {count('WILDCARD')} WC · {count('QUALIFYING')} QUALIF.
            · {count('WAITLIST')} EN ATTENTE · {list.freeSpots} PLACES LIBRES SUR {list.maxTeams}
          </Meta>
        </Header>
        {settings}

        {pendingBlock}

        <SectionTitle>INSCRITS</SectionTitle>
        {list.registrations.some((r) => r.tags.length) ? (
          <View style={styles.inline}>
            <Meta>Filtrer par étiquette</Meta>
            <ColorPicker
              selected={tagFilter}
              onPick={(c) => setTagFilter(tagFilter === c ? null : c)}
            />
          </View>
        ) : null}
        {active.map((r) => (
          <View key={r.id}>
            <Pressable accessibilityRole="button" onPress={() => toggle(r)} style={styles.row}>
              <Text style={[styles.tag, r.status === 'WILDCARD' && styles.tagWc]}>
                {r.forfeited ? 'FORF.' : tag(r)}
              </Text>
              <View style={styles.grow}>
                {r.players.map((p) => (
                  <Text key={p.id} style={styles.name}>
                    {p.lastName} {p.firstName}{' '}
                    <Meta>
                      · {p.ranking ?? 'NC'}
                      {event.gender === 'MEN' && p.sex === 'F'
                        ? ` → ${womanInMenRanking(p.ranking) ?? 'NC'} Messieurs (joueuse)`
                        : ''}
                    </Meta>
                  </Text>
                ))}
              </View>
              <View style={styles.right}>
                <Text style={styles.weight}>{r.weight ?? '—'}</Text>
                {r.seed ? <Meta>n° {r.seed}</Meta> : null}
              </View>
            </Pressable>
            {r.tags.length ? <TagChips tags={r.tags} /> : null}
            {open === r.id ? panel(r) : null}
          </View>
        ))}
        {list.blockedSpots ? (
          <ListRow>
            <Text style={styles.tag}>BLOQ.</Text>
            <Meta style={styles.grow}>
              {list.blockedSpots} place{list.blockedSpots > 1 ? 's' : ''} bloquée
              {list.blockedSpots > 1 ? 's' : ''}
            </Meta>
          </ListRow>
        ) : null}
        {withdrawn.length ? (
          <Meta>
            Désistées :{' '}
            {withdrawn.map((r) => r.players.map((p) => p.lastName).join(' / ')).join(', ')}
          </Meta>
        ) : null}

        {addBlock}
        {tailBlock}
        <Button
          label="Retour au tournoi"
          variant="discret"
          onPress={() =>
            router.replace({ pathname: '/tournoi/[id]', params: { id: tournamentId } })
          }
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const PAIR_COLUMNS: Column[] = [
  { label: 'N°', width: 64 },
  { label: 'Paire', flex: 1 },
  { label: 'Poids', width: 70 },
  { label: 'Licences', width: 170 },
  { label: 'Présence', width: 110 },
  { label: 'Paiement', width: 90 },
]
const GENDER_LONG = { MEN: 'Messieurs', WOMEN: 'Dames', MIXED: 'Mixte' } as const
const AGE_LABEL: Record<AgeGroup, string> = {
  U10: 'Moins de 10 ans',
  U12: 'Moins de 12 ans',
  U14: 'Moins de 14 ans',
  U16: 'Moins de 16 ans',
  U18: 'Moins de 18 ans',
  SENIOR: 'Seniors',
  PLUS_45: '45 ans et plus',
  PLUS_55: '55 ans et plus',
}

const styles = StyleSheet.create({
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  deskPanel: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderColor: colors.encre,
  },
  deskNote: { paddingHorizontal: 32, paddingVertical: 12 },
  deskSettings: {
    padding: 32,
    gap: 12,
    maxWidth: 820,
    borderTopWidth: 1.5,
    borderColor: colors.encre,
  },
  deskSide: { padding: 0 },
  sideFoot: { padding: 28, paddingTop: 0 },
  bar: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  barGap: { marginTop: 24, borderTopWidth: 1.5 },
  pendingRow: {
    gap: 12,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  pendingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  waitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    minHeight: 70,
    paddingHorizontal: 32,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  rank: { width: 56 },
  waitNote: { width: 190 },
  rules: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 16,
    gap: 8,
  },
  ruleRow: { flexDirection: 'row', gap: 16 },
  ruleKey: {
    width: 90,
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.grisTexte,
    textTransform: 'uppercase',
  },
  ruleValue: { flex: 1, fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
  presence: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.piste },
  absent: { color: colors.alerte },
  payState: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  deskSideContent: { padding: 28, gap: 12 },
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 20, gap: 12, maxWidth: 720, width: '100%' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 10,
  },
  tag: { fontFamily: fonts.display, fontSize: 22, color: colors.encre, width: 64 },
  tagWc: { color: colors.piste },
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  weight: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  right: { alignItems: 'flex-end' },
  small: { width: 140 },
  panel: {
    gap: 10,
    padding: 12,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  playerForm: { gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
})
