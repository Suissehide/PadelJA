import {
  Button,
  Choices,
  colors,
  Field,
  FieldLabel,
  fonts,
  Header,
  Kicker,
  ListRow,
  Meta,
  rules,
  SectionTitle,
  Status,
  TextLink,
  Title,
  useToast,
  useToastError,
} from '@padelja/design-system'
import type {
  AgeGroup,
  AvailabilitySlots,
  ClubPlayer,
  EventRegistrations,
  ManualStatus,
  RegistrationDetail,
  TournamentDetail,
} from '@padelja/shared'
import { Link, router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AddPairDialog } from '@/components/AddPairDialog'
import { BackButton } from '@/components/BackButton'
import { CancelDialog } from '@/components/CancelDialogs'
import { CutSettings } from '@/components/CutSettings'
import { type Column, DeskButton, desk, TableHead, TableRow } from '@/components/Desk'
import { EventRates } from '@/components/EventRates'
import { euros, PairPanel, pairNames, statusLabel } from '@/components/PairPanel'
import { type PlayerForm, type Sex, toInput } from '@/components/PlayerPicker'
import { ColorPicker, type Tag, TagChips, type TagColor } from '@/components/RegistrationTags'
import { SoloPairing } from '@/components/SoloPairing'
import { EventSwitch, PageHeader, SwitchBar, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

const GENDER_SHORT = { MEN: 'M', WOMEN: 'D', MIXED: 'X' } as const

const WAITLIST_ORDERS: { value: 'DATE' | 'WEIGHT'; label: string }[] = [
  {
    value: 'DATE',
    get label() {
      return tr('epreuve.dateInscription')
    },
  },
  {
    value: 'WEIGHT',
    get label() {
      return tr('epreuve.poidsPaire')
    },
  },
]
/** Ce que le choix change, dit en clair sous les cases. */
const WAITLIST_HINT = {
  get DATE() {
    return tr('epreuve.placeLibereeRevientPaire')
  },
  get WEIGHT() {
    return tr('epreuve.placeLibereeRevientPaire2')
  },
} as const

type ListFilter = 'all' | 'in' | 'wait'
const FILTERS: { value: ListFilter; label: string }[] = [
  {
    value: 'all',
    get label() {
      return tr('ja.toutes')
    },
  },
  {
    value: 'in',
    get label() {
      return tr('epreuve.titulaires')
    },
  },
  {
    value: 'wait',
    get label() {
      return tr('ja.attente')
    },
  },
]

const fold = (x: string) =>
  x
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Paires d'une épreuve : ajout, WC numérotées, attente, places bloquées, désistement, liste imprimable. */
export default function EventScreen() {
  const { id, tournamentId, vue } = useLocalSearchParams<{
    id: string
    tournamentId: string
    vue?: string
  }>()
  const [tournament, setTournament] = useState<TournamentDetail | null>(null)
  const [list, setList] = useState<EventRegistrations | null>(null)
  // Paire ouverte dans le panneau latéral, fenêtre d'ajout, paire tout juste ajoutée (en bleu)
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [fresh, setFresh] = useState<string | null>(null)
  const lastOpen = useRef<RegistrationDetail | null>(null)
  const [tagFilter, setTagFilter] = useState<TagColor | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ListFilter>('all')
  const toast = useToast()
  const [book, setBook] = useState<ClubPlayer[]>([])
  const [error, setError] = useToastError()
  const [nc, setNc] = useState({ men: '', women: '' })
  const [deadline, setDeadline] = useState('')
  const [minWeight, setMinWeight] = useState('')
  const [offerHours, setOfferHours] = useState('24')
  const [refusal, setRefusal] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [refusing, setRefusing] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // Présence (pointage du jour J) et reste à payer, pour le tableau des paires sur ordinateur
  const [presence, setPresence] = useState<Map<string, boolean>>(new Map())
  const [due, setDue] = useState<Map<string, number>>(new Map())
  const [rates, setRates] = useState<{ id: string; label: string; priceCents: number }[]>([])
  const desktop = useDesktop()
  const path = { tournamentId, eventId: id }
  const event = tournament?.events.find((e) => e.id === id)

  const load = useCallback(async () => {
    const [t, regs, conv, pay, rateList] = await Promise.all([
      api.GET('/tournaments/{tournamentId}', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/registrations', {
        params: { path: { tournamentId, eventId: id } },
      }),
      api.GET('/tournaments/{tournamentId}/convocations', { params: { path: { tournamentId } } }),
      api.GET('/tournaments/{tournamentId}/payments/summary', {
        params: { path: { tournamentId } },
      }),
      api.GET('/tournaments/{tournamentId}/events/{eventId}/rates', {
        params: { path: { tournamentId, eventId: id } },
      }),
    ])
    if (t.data) setTournament(t.data)
    setRates(rateList.data ?? [])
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

  /** Paire ajoutée : toast, mise en évidence quelques secondes dans la liste. */
  async function add(status: ManualStatus, players: [PlayerForm, PlayerForm]) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations', {
      params: { path },
      body: { status, players: [toInput(players[0]), toInput(players[1])] },
    })
    if (!apply(res) || !res.data) return false
    const licences = players.map((p) => p.licence.trim())
    const added = res.data.registrations.find((r) =>
      r.players.every((p) => licences.includes(p.licence)),
    )
    if (added) {
      setFresh(added.id)
      setTimeout(() => setFresh((f) => (f === added.id ? null : f)), 6000)
    }
    toast.success(
      tr.n('epreuve.ajouteePlaceLibre', res.data.freeSpots, {
        pair: added ? pairNames(added) : tr('ja.paire'),
        seed: added?.seed ? tr('epreuve.texte', { seed: added.seed }) : '',
      }),
    )
    return true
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

  /** Deux joueurs inscrits seuls réunis en paire par le JA. */
  const pairSolos = async (registrationIds: [string, string]) => {
    const ok = apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations/pair', {
        params: { path },
        body: { registrationIds },
      }),
    )
    if (ok) toast.success(tr('epreuve.paireFormeeDeuxJoueurs'))
    return ok
  }

  /** Tarif d'un joueur choisi par le JAP (null : retour au tarif d'office). */
  const setRate = async (shareId: string, rateId: string | null) => {
    const reg = list?.registrations.find((r) => r.shares.some((x) => x.id === shareId))
    if (!reg) return false
    const ok = apply(
      await api.PUT(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/shares/{shareId}/rate',
        { params: { path: { ...path, registrationId: reg.id, shareId } }, body: { rateId } },
      ),
    )
    if (ok) load()
    return ok
  }

  /** Remboursement total, ou partiel si un montant est donné (PJA-57). */
  const refund = async (paymentId: string, cents?: number) => {
    const { error: failure } = await api.POST(
      '/tournaments/{tournamentId}/payments/{paymentId}/refund',
      {
        params: { path: { tournamentId, paymentId } },
        body: { amountCents: cents, reason: 'Remboursement par le juge-arbitre' },
      },
    )
    if (failure) {
      setError(errorMessage(failure))
      return false
    }
    toast.success(
      cents ? tr('epreuve.rembourses', { cents: euros(cents) }) : tr('epreuve.paiementRembourse'),
    )
    load()
    return true
  }

  /** Annulation de l'épreuve : toutes les paires retirées, remboursées et prévenues. */
  const cancelEvent = async (body: { reason: string; sms: boolean }) => {
    const { data, error: failure } = await api.POST(
      '/tournaments/{tournamentId}/events/{eventId}/cancel',
      { params: { path }, body },
    )
    if (!data) return setError(errorMessage(failure))
    setCancelling(false)
    toast.success(
      tr('epreuve.epreuveAnnuleePairesRetirees', {
        withdrawn: data.withdrawn,
        refunding: data.refunding,
      }),
    )
    load()
  }

  const withdraw = async (r: RegistrationDetail) => {
    const ok = apply(
      await api.POST(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/withdraw',
        { params: { path: { ...path, registrationId: r.id } }, body: { promote: true } },
      ),
    )
    if (ok) {
      toast.success(tr('epreuve.desistee', { r: pairNames(r) }))
      setOpen(null)
    }
    return ok
  }

  /** Pointage de la paire depuis le panneau (même pointage que l'écran du jour J). */
  const checkIn = async (r: RegistrationDetail, present: boolean) => {
    const res = await api.POST('/tournaments/{tournamentId}/convocations/check-in', {
      params: { path: { tournamentId } },
      body: { teamId: r.teamId, present },
    })
    if (!res.response.ok) {
      setError(errorMessage(res.error))
      return false
    }
    setPresence((m) => new Map(m).set(r.teamId, present))
    toast.success(
      `${pairNames(r)} ${present ? tr('epreuve.presente') : tr('epreuve.remiseAbsente')}`,
    )
    return true
  }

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

  /** Changement de partenaire : le joueur à cette place est remplacé par un autre. */
  const replacePlayer = async (r: RegistrationDetail, position: 1 | 2, player: PlayerForm) => {
    const ok = apply(
      await api.PUT(
        '/tournaments/{tournamentId}/events/{eventId}/registrations/{registrationId}/players/{position}',
        {
          params: { path: { ...path, registrationId: r.id, position } },
          body: toInput(player),
        },
      ),
    )
    if (ok)
      toast.success(
        tr('epreuve.joueurRemplacePar', {
          position,
          firstName: player.firstName,
          lastName: player.lastName,
        }),
      )
    return ok
  }

  async function forfeit(r: RegistrationDetail, justified: boolean, reason: string) {
    const res = await api.POST('/tournaments/{tournamentId}/events/{eventId}/draw/forfeit', {
      params: { path },
      body: { teamId: r.teamId, justified, ...(reason ? { reason } : {}) },
    })
    if (!res.data) {
      setError(errorMessage(res.error))
      return false
    }
    toast.success(
      tr('epreuve.forfaitDeclarePour', {
        kind: justified ? tr('ja.justifie') : tr('ja.nonJustifie'),
        r: pairNames(r),
      }),
    )
    load()
    return true
  }

  async function seed() {
    apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations/seeding', {
        params: { path },
        body: { ncRankMen: Number(nc.men), ncRankWomen: Number(nc.women || nc.men) },
      }),
    )
  }

  async function swapWith(r: RegistrationDetail, seed: number, reason: string) {
    const other = list?.registrations.find((x) => x.seed === seed)
    if (!other) {
      setError(tr('epreuve.aucunePaire', { seed }))
      return false
    }
    const ok = apply(
      await api.POST('/tournaments/{tournamentId}/events/{eventId}/registrations/seeding/swap', {
        params: { path },
        body: { a: r.id, b: other.id, reason },
      }),
    )
    if (ok) toast.success(tr('epreuve.echanges', { r: pairNames(r), other: pairNames(other) }))
    return ok
  }

  /** Date limite des inscriptions en ligne, saisie à l'heure du téléphone (« 2027-03-01 23:59 »). */
  async function saveDeadline() {
    const value = deadline.trim()
    const date = value ? new Date(value.replace(' ', 'T')) : null
    if (date && Number.isNaN(date.getTime())) return setError(tr('epreuve.dateLimiteFormatAaaa'))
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
        <Meta style={styles.content}>{error ?? tr('common.loading')}</Meta>
      </SafeAreaView>
    )

  const registered = list.registrations.filter(
    (r) => r.status !== 'WITHDRAWN' && r.status !== 'PENDING_VALIDATION' && r.status !== 'SOLO',
  )
  const solos = list.registrations.filter((r) => r.status === 'SOLO')
  const q = fold(query.trim())
  // Liste affichée : recherche (nom ou licence), filtre titulaires / attente, étiquette
  const active = registered.filter(
    (r) =>
      (!tagFilter || r.tags.some((t) => t.color === tagFilter)) &&
      (filter === 'all' || (filter === 'wait') === (r.status === 'WAITLIST')) &&
      (!q || r.players.some((p) => fold(`${p.lastName} ${p.firstName} ${p.licence}`).includes(q))),
  )
  const pending = list.registrations.filter((r) => r.status === 'PENDING_VALIDATION')
  const withdrawn = list.registrations.filter((r) => r.status === 'WITHDRAWN')
  const count = (s: string) => registered.filter((r) => r.status === s).length
  const waiting = registered
    .filter((r) => r.status === 'WAITLIST')
    .sort((a, b) => (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0))

  const short = tr.label(`${event.category} ${GENDER_SHORT[event.gender]}`)
  const sexes: [Sex, Sex] =
    event.gender === 'WOMEN' ? ['F', 'F'] : event.gender === 'MIXED' ? ['M', 'F'] : ['M', 'M']
  const openReg = registered.find((r) => r.id === open) ?? null
  const openIndex = open ? active.findIndex((r) => r.id === open) : -1
  const go = (step: number) => {
    const next = active[openIndex + step]
    if (next) setOpen(next.id)
  }
  // Dernière paire ouverte : le panneau la garde affichée pendant qu'il se referme
  if (openReg) lastOpen.current = openReg
  const shownReg = openReg ?? registered.find((r) => r.id === lastOpen.current?.id) ?? null
  const sidePanel = shownReg ? (
    <PairPanel
      open={!!openReg}
      reg={shownReg}
      eventLabel={short}
      men={event.gender === 'MEN'}
      position={{
        index: Math.max(0, openIndex),
        total: active.length,
        onPrev: () => go(-1),
        onNext: () => go(1),
      }}
      onClose={() => setOpen(null)}
      present={presence.get(shownReg.teamId)}
      due={due.get(shownReg.id)}
      book={book}
      clubId={clubId}
      nextWaiting={waiting[0] && waiting[0].id !== shownReg.id ? pairNames(waiting[0]) : undefined}
      actions={{
        setStatus: (s) => setRegStatus(shownReg.id, s),
        setHideName: (pos, hide) => setHideName(shownReg.id, pos, hide),
        setSlots: (v) => setSlots(shownReg.id, v),
        setTags: (tags) => setTags(shownReg.id, tags),
        replacePlayer: (pos, player) => replacePlayer(shownReg, pos, player),
        checkIn: (present) => checkIn(shownReg, present),
        cash: () => router.push({ pathname: '/caisse/[id]', params: { id: tournamentId } }),
        swap: (seed, reason) => swapWith(shownReg, seed, reason),
        withdraw: () => withdraw(shownReg),
        forfeit: (justified, reason) => forfeit(shownReg, justified, reason),
        refund,
        setRate,
      }}
      rates={rates}
    />
  ) : null
  const addDialog = (
    <AddPairDialog
      open={adding}
      onClose={() => setAdding(false)}
      title={tr('epreuve.ajouterPaire', { short })}
      sexes={sexes}
      men={event.gender === 'MEN'}
      freeSpots={list.freeSpots}
      book={book}
      clubId={clubId}
      onAdd={add}
    />
  )
  const cancelDialog = (
    <CancelDialog
      tournamentId={tournamentId}
      open={cancelling}
      title={tr('epreuve.annulerEpreuve', { short })}
      text={tr('cancel.eventText')}
      confirmLabel={tr('epreuve.annulerEpreuve2')}
      onConfirm={cancelEvent}
      onClose={() => setCancelling(false)}
    />
  )

  const settings = (
    <>
      <View style={styles.inline}>
        <SectionTitle style={styles.grow}>
          {tr('epreuve.placesBloquees', { blockedSpots: list.blockedSpots })}
        </SectionTitle>
        <Button
          label="−"
          variant="contour"
          onPress={() => block(-1)}
          disabled={!list.blockedSpots}
        />
        <Button label="+" variant="contour" onPress={() => block(1)} />
      </View>

      <SectionTitle>{tr('epreuve.tarifsParJoueur')}</SectionTitle>
      <EventRates
        tournamentId={tournamentId}
        eventId={id}
        basePriceCents={event.priceCents}
        onSaved={load}
      />

      <SectionTitle>{tr('epreuve.inscriptionLigne')}</SectionTitle>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('epreuve.dateLimiteVideJusqu')}
            value={deadline}
            onChangeText={setDeadline}
            placeholder="2027-03-01 23:59"
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('epreuve.poidsMinimumPairePlus')}
            value={minWeight}
            onChangeText={setMinWeight}
            keyboardType="number-pad"
            placeholder={tr('ja.aucun')}
          />
        </View>
      </View>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('epreuve.delaiPourConfirmerPlace')}
            value={offerHours}
            onChangeText={setOfferHours}
            keyboardType="number-pad"
          />
        </View>
      </View>

      <View style={styles.field}>
        <FieldLabel>{tr('epreuve.ordreListeAttente')}</FieldLabel>
        <Choices
          size="petit"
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
        <Meta>{WAITLIST_HINT[event?.waitlistOrder ?? 'DATE']}</Meta>
      </View>
      <Button label={tr('common.save')} variant="contour" onPress={saveDeadline} />

      <SectionTitle>{tr('epreuve.cutSelectionPoids')}</SectionTitle>
      <CutSettings
        tournamentId={tournamentId}
        eventId={id}
        category={event.category}
        startsOn={tournament?.startsOn ?? ''}
        list={list}
        onChange={load}
      />

      <SectionTitle>{tr('epreuve.ordreEntreeTetesSerie')}</SectionTitle>
      <Meta>{tr('epreuve.classePairesPoidsPour')}</Meta>
      <Meta>
        {list.drawSeed
          ? tr('epreuve.dernierCalculGraineRejouable', {
              value: new Date(list.seededAt ?? '').toLocaleString(localeTag()),
              drawSeed: list.drawSeed,
            })
          : tr('epreuve.pasEncoreCalcule')}
      </Meta>
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('epreuve.rangNcMessieurs')}
            value={nc.men}
            onChangeText={(v) => setNc({ ...nc, men: v })}
            keyboardType="number-pad"
            placeholder="13026"
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('epreuve.rangNcDames')}
            value={nc.women}
            onChangeText={(v) => setNc({ ...nc, women: v })}
            keyboardType="number-pad"
            placeholder="4501"
          />
        </View>
        <Button
          label={tr('epreuve.calculer')}
          variant="contour"
          onPress={seed}
          disabled={!nc.men}
        />
      </View>

      {/* Tableau et poules sont dans le menu ; restent la formule et l'impression */}
      <View style={styles.field}>
        <FieldLabel>{tr('epreuve.formuleTableau')}</FieldLabel>
        <Link href={{ pathname: '/formule/[id]', params: { id, tournamentId } }} asChild>
          <Button
            label={
              event.drawFormat
                ? tr('epreuve.changer', { format: event.drawFormat })
                : tr('epreuve.choisirFormule')
            }
            variant="contour"
            arrow
          />
        </Link>
      </View>
      <Link href={{ pathname: '/impression/[id]', params: { id, tournamentId } }} asChild>
        <Button label={tr('ja.imprimer')} variant="contour" />
      </Link>
    </>
  )
  const pendingBlock = (
    <>
      <SoloPairing solos={solos} onPair={pairSolos} />
      {pending.length ? <SectionTitle>{tr('epreuve.valider')}</SectionTitle> : null}
      {pending.map((r) => (
        <View key={`${r.id}-pending`} style={styles.panel}>
          {r.players.map((p) => (
            <Text key={p.id} style={styles.name}>
              {p.lastName} {p.firstName} <Meta>· {p.ranking ?? 'NC'}</Meta>
            </Text>
          ))}
          {r.validationReasons.map((reason) => (
            <Meta key={reason}>▲ {tr.label(reason)}</Meta>
          ))}
          <Field
            label={tr('epreuve.messageCapitaineSiRefus')}
            value={refusal}
            onChangeText={setRefusal}
          />
          <View style={styles.inline}>
            <Button label={tr('ja.valider')} onPress={() => decide(r.id, true)} />
            <Button
              label={tr('epreuve.refuser')}
              variant="contour"
              onPress={() => decide(r.id, false)}
            />
          </View>
        </View>
      ))}
    </>
  )
  const switcher = (v?: string) =>
    tournament ? (
      <EventSwitch
        events={tournament.events}
        current={id}
        href={(e) => ({ pathname: '/epreuve/[id]', params: { id: e, tournamentId, vue: v } })}
      />
    ) : null
  const names = pairNames

  if (desktop && vue === 'inscriptions') {
    const waitlist = active
      .filter((r) => r.status === 'WAITLIST')
      .sort((a, b) => (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0))
    const confirmed = list.maxTeams - list.blockedSpots - list.freeSpots
    const link = `${Platform.OS === 'web' ? window.location.origin : ''}/inscription/${tournament?.code ?? ''}`
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('epreuve.placesValiderAttente', {
            short,
            confirmed,
            maxTeams: list.maxTeams,
            n: pending.length,
            n2: waitlist.length,
            solos: solos.length ? ` · ${tr.n('epreuve.seuls', solos.length)}` : '',
          })}
          title={event.cancelledAt ? tr('cancel.eventCancelled') : tr('public.step.registration')}
        >
          {switcher('inscriptions')}
        </PageHeader>
        <View style={desk.columns}>
          <ScrollView style={desk.main}>
            <Text style={styles.bar}>{tr('epreuve.valider2', { n: pending.length })}</Text>
            {pending.map((r) => {
              const paid = r.payments.reduce((n, p) => n + p.amountCents - p.refundedCents, 0)
              return (
                <View key={r.id} style={styles.pendingRow}>
                  <View style={styles.pendingHead}>
                    <View style={styles.grow}>
                      <Text style={desk.pair}>{names(r)}</Text>
                      <Text style={desk.body}>
                        {r.contactEmail
                          ? tr('epreuve.inscritsLigne')
                          : tr('epreuve.inscritsParClub')}{' '}
                        ·{' '}
                        {paid
                          ? tr('epreuve.paye', { paid: euros(paid) })
                          : tr('epreuve.paiementSurPlace')}
                      </Text>
                    </View>
                    <DeskButton label={tr('epreuve.accepter')} onPress={() => decide(r.id, true)} />
                    <DeskButton
                      label={tr('epreuve.refuser')}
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
                          label={tr('epreuve.messageCapitaineFacultatif')}
                          value={refusal}
                          onChangeText={setRefusal}
                        />
                      </View>
                      <DeskButton
                        label={tr('epreuve.confirmerRefus')}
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
              <Text style={[desk.body, styles.deskNote]}>
                {tr('epreuve.aucuneInscriptionValider')}
              </Text>
            ) : null}
            {solos.length ? (
              <View style={styles.deskNote}>
                <SoloPairing solos={solos} onPair={pairSolos} />
              </View>
            ) : null}
            <Text style={[styles.bar, styles.barGap]}>
              {tr('epreuve.listeAttentePromotion', {
                mode:
                  event.waitlistOrder === 'WEIGHT'
                    ? tr('epreuve.poids')
                    : tr('epreuve.parDateInscription'),
              })}
            </Text>
            {waitlist.map((r) => (
              <View key={r.id} style={styles.waitRow}>
                <Text style={[desk.bigPiste, styles.rank]}>{r.waitlistRank ?? '—'}</Text>
                <Text style={[desk.pair, styles.grow]} numberOfLines={1}>
                  {names(r)}
                </Text>
                <Text style={[desk.body, styles.waitNote]}>
                  {r.offerExpiresAt
                    ? tr('epreuve.placeProposeeReponseAvant', {
                        date: new Date(r.offerExpiresAt).toLocaleString(localeTag(), {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      })
                    : tr('epreuve.prevenusSiPlaceSe')}
                </Text>
              </View>
            ))}
            {waitlist.length === 0 ? (
              <Text style={[desk.body, styles.deskNote]}>{tr('epreuve.personneListeAttente')}</Text>
            ) : null}
            {withdrawn.length ? (
              <Meta style={styles.deskNote}>
                {tr('epreuve.desistees', { names: withdrawn.map(names).join(', ') })}
              </Meta>
            ) : null}
            <View style={styles.deskSettings}>{settings}</View>
          </ScrollView>
          <View style={[desk.side, styles.deskSide]}>
            <ScrollView contentContainerStyle={styles.deskSideContent}>
              <Text style={desk.h2}>{tr('epreuve.reglesEpreuve')}</Text>
              <View style={styles.rules}>
                {[
                  [tr('ja.categorie'), `${event.category} ${GENDER_LONG[event.gender]}`],
                  [tr('epreuve.age'), AGE_LABEL[event.ageGroup]],
                  [tr('epreuve.plafond'), tr.n('ja.paires', list.maxTeams)],
                  [
                    tr('ja.cloture'),
                    event.registrationClosesAt
                      ? new Date(event.registrationClosesAt).toLocaleString(localeTag(), {
                          weekday: 'long',
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : tr('epreuve.clotureTournoi'),
                  ],
                  [
                    tr('epreuve.prix'),
                    event.priceCents
                      ? `${tr('ja.parJoueur', { price: euros(event.priceCents) })}${rates.length ? ` · ${rates.map((x) => `${x.label} ${euros(x.priceCents)}`).join(' · ')}` : ''}`
                      : tr('common.free'),
                  ],
                  [
                    tr('epreuve.poidsMin'),
                    event.minPairWeight ? String(event.minPairWeight) : tr('ja.aucun'),
                  ],
                ].map(([k, v]) => (
                  <View key={k} style={styles.ruleRow}>
                    <Text style={styles.ruleKey}>{k}</Text>
                    <Text style={styles.ruleValue}>{v}</Text>
                  </View>
                ))}
              </View>
              <Text style={desk.body}>{tr('epreuve.inscriptionQuiNePasse')}</Text>
            </ScrollView>
            <View style={styles.sideFoot}>
              {Platform.OS === 'web' ? (
                <DeskButton
                  label={copied ? tr('share.linkCopied') : tr('epreuve.partagerLienInscription')}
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

  const toolbar = (
    <View style={styles.toolbar}>
      <View style={styles.search}>
        <Field
          label={tr('epreuve.rechercher')}
          value={query}
          onChangeText={setQuery}
          placeholder={tr('epreuve.nomOuLicence')}
          autoCorrect={false}
        />
      </View>
      <SwitchBar options={FILTERS} value={filter} onChange={setFilter} />
      {list.registrations.some((r) => r.tags.length) ? (
        <ColorPicker
          selected={tagFilter}
          onPick={(c) => setTagFilter(tagFilter === c ? null : c)}
        />
      ) : null}
      <View style={styles.grow} />
      {Platform.OS === 'web' ? (
        <DeskButton label={tr('ja.imprimer')} tone="contour" onPress={() => window.print()} />
      ) : null}
      <DeskButton label={tr('epreuve.ajouterPaire2')} onPress={() => setAdding(true)} />
    </View>
  )
  const summary = tr.n('epreuve.pairesPlaceLibreAttente', list.freeSpots, {
    pairs: registered.length - count('WAITLIST'),
    waiting: count('WAITLIST'),
    text: list.blockedSpots ? tr.n('epreuve.bloquee', list.blockedSpots) : '',
  })
  const empty = (
    <Text style={[desk.body, styles.deskNote]}>
      {registered.length
        ? tr('epreuve.aucunePaireNeCorrespond')
        : tr('epreuve.aucunePaireInscritePour')}
    </Text>
  )

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={tr('epreuve.inscritesPlacesLibresSur', {
            short,
            n: registered.length,
            freeSpots: list.freeSpots,
            maxTeams: list.maxTeams,
          })}
          title={event.cancelledAt ? tr('cancel.eventCancelled') : tr('ja.paires')}
        >
          {switcher()}
        </PageHeader>
        {toolbar}
        <ScrollView style={desk.main}>
          <TableHead columns={PAIR_COLUMNS} />
          {active.map((r) => {
            const here = presence.get(r.teamId)
            const left = due.get(r.id)
            const on = r.id === open || r.id === fresh
            const waitlisted = r.status === 'WAITLIST'
            return (
              <TableRow key={r.id} columns={PAIR_COLUMNS} live={on} onPress={() => setOpen(r.id)}>
                <Text style={[desk.bigPiste, on && desk.onLive]}>
                  {r.seed ? String(r.seed).padStart(2, '0') : '—'}
                </Text>
                <View style={styles.pairCell}>
                  <Text style={[desk.pair, on && desk.onLive]} numberOfLines={2}>
                    {names(r)}
                  </Text>
                  {r.tags.length ? <TagChips tags={r.tags} /> : null}
                </View>
                <Text style={[desk.data, on && desk.onLive, r.forfeited && styles.absent]}>
                  {statusLabel(r)}
                </Text>
                <Text style={[desk.data, on && desk.onLive]}>
                  {r.weight?.toLocaleString(localeTag()) ?? '—'}
                </Text>
                <Text
                  style={[
                    styles.presence,
                    !here && styles.absent,
                    on && desk.onLive,
                    waitlisted && styles.muted,
                  ]}
                >
                  {waitlisted ? '—' : here ? tr('ja.presente') : tr('ja.absente')}
                </Text>
                <Text style={[styles.payState, on && desk.onLive]}>
                  {waitlisted || left === undefined
                    ? '—'
                    : left > 0
                      ? tr('epreuve.surPlace')
                      : r.payments.length
                        ? tr('ui.payment.paye')
                        : tr('epreuve.offert')}
                </Text>
                <Text style={[styles.chevron, on && desk.onLive]}>›</Text>
              </TableRow>
            )
          })}
          {active.length ? null : empty}
          <View style={[desk.footer, styles.footer]}>
            <Text style={[desk.small, styles.grow]}>{summary}</Text>
            {event.cancelledAt ? null : (
              <TextLink
                label={tr('epreuve.annulerEpreuve2')}
                tone="alerte"
                onPress={() => setCancelling(true)}
              />
            )}
          </View>
        </ScrollView>
        {sidePanel}
        {addDialog}
        {cancelDialog}
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header>
          <Kicker>
            {tournament?.name.toUpperCase()}
            {event.cancelledAt ? ` · ${tr('cancel.eventCancelled').toUpperCase()}` : ''}
          </Kicker>
          <Title>
            {event.category} {GENDER_LONG[event.gender].toUpperCase()}
          </Title>
          <Meta>
            {tr('epreuve.titulairesWcQualifAttente', {
              main: count('CONFIRMED'),
              wild: count('WILDCARD'),
              qualif: count('QUALIFYING'),
              pairs: count('WAITLIST'),
              freeSpots: list.freeSpots,
              maxTeams: list.maxTeams,
            })}
          </Meta>
        </Header>
        {settings}

        {pendingBlock}

        <SectionTitle>{tr('epreuve.inscrits')}</SectionTitle>
        <Button label={tr('epreuve.ajouterPaire2')} onPress={() => setAdding(true)} />
        <Field
          label={tr('epreuve.rechercher')}
          value={query}
          onChangeText={setQuery}
          placeholder={tr('epreuve.nomOuLicence')}
          autoCorrect={false}
        />
        <Choices size="petit" options={FILTERS} value={filter} onChange={setFilter} />
        {list.registrations.some((r) => r.tags.length) ? (
          <View style={styles.inline}>
            <Meta>{tr('epreuve.filtrerParEtiquette')}</Meta>
            <ColorPicker
              selected={tagFilter}
              onPick={(c) => setTagFilter(tagFilter === c ? null : c)}
            />
          </View>
        ) : null}
        {active.map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            onPress={() => setOpen(r.id)}
            style={[styles.row, r.id === fresh && styles.rowFresh]}
          >
            <Text style={styles.tag}>{r.seed ? String(r.seed).padStart(2, '0') : '—'}</Text>
            <View style={styles.grow}>
              <Text style={styles.name}>{names(r)}</Text>
              <Meta>
                {tr('epreuve.poids2', {
                  r: statusLabel(r),
                  value: r.weight?.toLocaleString(localeTag()) ?? '—',
                })}
              </Meta>
              {r.tags.length ? <TagChips tags={r.tags} /> : null}
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}
        {active.length ? null : (
          <Meta>
            {registered.length
              ? tr('epreuve.aucunePaireNeCorrespond')
              : tr('epreuve.aucunePaireInscritePour')}
          </Meta>
        )}
        {list.blockedSpots ? (
          <ListRow>
            <Text style={styles.tag}>{tr('epreuve.bloq')}</Text>
            <Meta style={styles.grow}>{tr.n('epreuve.placeBloquee', list.blockedSpots)}</Meta>
          </ListRow>
        ) : null}
        {withdrawn.length ? (
          <Meta>{tr('epreuve.desistees', { names: withdrawn.map(names).join(', ') })}</Meta>
        ) : null}
        <Meta>{summary}</Meta>
        {Platform.OS === 'web' ? (
          <Button
            label={tr('epreuve.imprimerListe')}
            variant="contour"
            onPress={() => window.print()}
          />
        ) : null}
        {event.cancelledAt ? null : (
          <Button
            label={tr('epreuve.annulerEpreuve2')}
            variant="discret"
            onPress={() => setCancelling(true)}
          />
        )}
        <BackButton
          label={tr('ja.retourTournoi')}
          onPress={() =>
            router.replace({ pathname: '/tournoi/[id]', params: { id: tournamentId } })
          }
        />
      </ScrollView>
      {sidePanel}
      {addDialog}
      {cancelDialog}
    </SafeAreaView>
  )
}

const PAIR_COLUMNS: Column[] = [
  {
    get label() {
      return tr('epreuve.numero')
    },
    width: 64,
  },
  {
    get label() {
      return tr('ja.paire')
    },
    flex: 1,
  },
  {
    get label() {
      return tr('ja.statut')
    },
    width: 110,
  },
  {
    get label() {
      return tr('epreuve.poids3')
    },
    width: 80,
  },
  {
    get label() {
      return tr('epreuve.presence')
    },
    width: 120,
  },
  {
    get label() {
      return tr('ja.paiement')
    },
    width: 100,
  },
  { label: '', width: 24 },
]
const GENDER_LONG = {
  get MEN() {
    return tr('gender.MEN')
  },
  get WOMEN() {
    return tr('gender.WOMEN')
  },
  get MIXED() {
    return tr('gender.MIXED')
  },
} as const
const AGE_LABEL: Record<AgeGroup, string> = {
  get U10() {
    return tr('epreuve.moins10Ans')
  },
  get U12() {
    return tr('epreuve.moins12Ans')
  },
  get U14() {
    return tr('epreuve.moins14Ans')
  },
  get U16() {
    return tr('epreuve.moins16Ans')
  },
  get U18() {
    return tr('epreuve.moins18Ans')
  },
  get SENIOR() {
    return tr('epreuve.seniors')
  },
  get PLUS_45() {
    return tr('epreuve.45AnsPlus')
  },
  get PLUS_55() {
    return tr('epreuve.55AnsPlus')
  },
}

const styles = StyleSheet.create({
  field: { gap: 8 },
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
  name: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  panel: {
    gap: 10,
    padding: 12,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: 12,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  search: { width: 320 },
  pairCell: { gap: 6 },
  footer: { borderTopWidth: 0 },
  muted: { color: colors.grisTexte },
  chevron: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.encre },
  rowFresh: { backgroundColor: colors.blanc, borderColor: colors.piste, borderBottomWidth: 3 },
})
