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
  Title,
} from '@padelja/design-system'
import { womanInMenRanking } from '@padelja/fft-rules'
import type {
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
                onChange({
                  licence: p.licence,
                  lastName: p.lastName,
                  firstName: p.firstName,
                  ranking: p.ranking ? String(p.ranking) : '',
                  email: p.email ?? '',
                  phone: p.phone ?? '',
                  sex: p.sex,
                })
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
            onChangeText={set('licence')}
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
  const { id, tournamentId } = useLocalSearchParams<{ id: string; tournamentId: string }>()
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
  const desktop = useDesktop()
  const path = { tournamentId, eventId: id }
  const event = tournament?.events.find((e) => e.id === id)

  const load = useCallback(async () => {
    const [t, regs] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
        params: { path: { tournamentId, eventId: id } },
      }),
    ])
    if (t.data) setTournament(t.data)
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
      <SectionTitle>AJOUTER UNE PAIRE</SectionTitle>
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

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={`${event.category} ${GENDER[event.gender]} · ${active.length} inscrites · ${list.freeSpots} places libres sur ${list.maxTeams}`}
          title="Paires"
        >
          {tournament ? (
            <EventSwitch
              events={tournament.events}
              current={id}
              href={(e) => ({ pathname: '/epreuve/[id]', params: { id: e, tournamentId } })}
            />
          ) : null}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            {pendingBlock}
            <TableHead columns={PAIR_COLUMNS} />
            {active.map((r) => (
              <View key={r.id}>
                <TableRow columns={PAIR_COLUMNS} onPress={() => toggle(r)}>
                  <Text style={desk.bigPiste}>
                    {r.seed ? String(r.seed).padStart(2, '0') : '—'}
                  </Text>
                  <View>
                    <Text style={desk.pair} numberOfLines={1}>
                      {r.players.map((p) => p.lastName).join(' / ')}
                    </Text>
                    {r.tags.length ? <TagChips tags={r.tags} /> : null}
                  </View>
                  <Text style={desk.data}>{r.weight ?? '—'}</Text>
                  <Text style={desk.small} numberOfLines={1}>
                    {r.players.map((p) => p.licence).join(' · ')}
                  </Text>
                  <DeskTag
                    label={r.forfeited ? 'Forfait' : tag(r)}
                    tone={r.forfeited ? 'late' : r.status === 'WAITLIST' ? 'ok' : 'piste'}
                  />
                </TableRow>
                {open === r.id ? <View style={styles.deskPanel}>{panel(r)}</View> : null}
              </View>
            ))}
            {withdrawn.length ? (
              <Meta style={styles.deskNote}>
                Désistées :{' '}
                {withdrawn.map((r) => r.players.map((p) => p.lastName).join(' / ')).join(', ')}
              </Meta>
            ) : null}
            <View style={styles.deskSettings}>
              {settings}
              {tailBlock}
            </View>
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
  { label: 'N°', width: 72 },
  { label: 'Paire', flex: 1 },
  { label: 'Poids', width: 80 },
  { label: 'Licences', width: 170 },
  { label: 'Statut', width: 130 },
]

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
