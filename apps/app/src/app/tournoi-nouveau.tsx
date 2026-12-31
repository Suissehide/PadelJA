import {
  Check,
  Choices,
  Copy,
  colors,
  Field,
  fonts,
  Icon,
  Link2,
  type LucideIcon,
  Menu,
  Plus,
  Title,
  useToastError,
  X,
} from '@padelja/design-system'
import { suggestFormats } from '@padelja/fft-rules'
import type { Court, EventInput, MyClub, TenupFiche, Tournament } from '@padelja/shared'
import { router } from 'expo-router'
import { createElement, type ReactNode, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { NeedClub } from '@/components/Onboarding'
import { PageHeader, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { CURRENT_CLUB, chooseClub, storage } from '@/lib/storage'

/**
 * Nouveau tournoi (maquette Web 06, 06b, 06c) : un seul écran, trois départs (lien Ten'Up, refaire
 * le dernier, nouveau) et un récap à droite où le format et les paires de chaque épreuve se
 * changent sur place. Pistes et horaires sont réglés par défaut, modifiables ensuite.
 */

type Mode = 'tenup' | 'copy' | 'new'
type Gender = 'MEN' | 'WOMEN' | 'MIXED'
type RecapEvent = EventInput & { key: string; tag: 'suggested' | 'copied' | null }

const LEVELS = ['P25', 'P100', 'P250', 'P500', 'P1000', 'P1500', 'P2000'] as const
const GENDERS: { value: Gender; label: string }[] = [
  {
    value: 'MEN',
    get label() {
      return tr('gender.MEN')
    },
  },
  {
    value: 'WOMEN',
    get label() {
      return tr('gender.WOMEN')
    },
  },
  {
    value: 'MIXED',
    get label() {
      return tr('gender.MIXED')
    },
  },
]
const GENDER_LABEL: Record<Gender, string> = {
  get MEN() {
    return tr('gender.MEN')
  },
  get WOMEN() {
    return tr('gender.WOMEN')
  },
  get MIXED() {
    return tr('gender.MIXED')
  },
}
const TEAMS = [8, 12, 16, 20, 24, 32, 48] as const
const DAY_START = '09:00'
const DAY_END = '20:00'

const keyOf = (category: string, gender: Gender) => `${category}-${gender}`
const nextSaturday = () => {
  const d = new Date()
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7))
  return d.toISOString().slice(0, 10)
}
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
const longDate = (iso: string) => {
  const s = new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const dayMonth = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), { day: 'numeric', month: 'long' })
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** Formules possibles d'une épreuve, la conseillée en tête (même tri que la page Formule). */
function formatsFor(
  e: Pick<EventInput, 'maxTeams' | 'matchFormat'>,
  courts: number,
  window: number,
) {
  return suggestFormats({
    teams: Math.min(e.maxTeams, 64),
    courts: courts || 1,
    windowMin: window,
    matchFormat: e.matchFormat,
  }).sort(
    (a, b) =>
      Number(b.fits && b.meetsMinimum) - Number(a.fits && a.meetsMinimum) ||
      b.minMatches - a.minMatches ||
      a.durationMin - b.durationMin,
  )
}

const blankEvent = (category: string, gender: Gender): Omit<RecapEvent, 'drawFormat' | 'tag'> => ({
  key: keyOf(category, gender),
  category,
  gender,
  ageGroup: 'SENIOR',
  matchFormat: 'B2',
  maxTeams: 16,
  blockedSpots: 0,
  priceCents: 0,
})

/** Champ date : sélecteur natif du navigateur sur le web, saisie JJ/MM/AAAA ailleurs. */
function DateInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  if (Platform.OS !== 'web')
    return (
      <Field
        label={label}
        value={value}
        onChangeText={(t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && onChange(t)}
        placeholder={tr('ja.aaaaMmJj')}
      />
    )
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      {createElement('input', {
        type: 'date',
        value,
        'aria-label': label,
        onChange: (ev: { target: { value: string } }) =>
          ev.target.value && onChange(ev.target.value),
        style: {
          height: 46,
          boxSizing: 'border-box',
          border: `2px solid ${colors.encre}`,
          background: colors.blanc,
          padding: '0 12px',
          fontFamily: 'IBMPlexMono_500Medium, monospace',
          fontSize: 15,
          color: colors.encre,
        },
      })}
    </View>
  )
}

function Radio({ on }: { on: boolean }) {
  return <View style={styles.radio}>{on ? <View style={styles.radioDot} /> : null}</View>
}

/** Un départ : en-tête cliquable, contenu ouvert seulement pour le départ choisi. */
function Start({
  n,
  icon,
  title,
  on,
  onPress,
  children,
}: {
  n: number
  icon: LucideIcon
  title: string
  on: boolean
  onPress: () => void
  children: ReactNode
}) {
  return (
    <View style={[styles.start, on && styles.startOn]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        onPress={onPress}
        style={styles.startHead}
      >
        <Radio on={on} />
        <View style={[styles.startIcon, on && styles.startIconOn]}>
          <Icon icon={icon} size={22} color={on ? colors.blanc : colors.encre} />
        </View>
        <Text style={styles.startTitle}>
          {n} · {title}
        </Text>
      </Pressable>
      {on ? <View style={styles.startBody}>{children}</View> : null}
    </View>
  )
}

/** Sélecteur compact du récap (format, paires) : bouton à chevron, liste en menu. */
function Select({
  value,
  items,
}: {
  value: string
  items: { label: string; selected: boolean; detail?: string; onPress: () => void }[]
}) {
  return (
    <Menu
      items={items}
      width={320}
      triggerLabel={value}
      trigger={({ open }) => (
        <View style={[styles.select, open && styles.selectOpen]}>
          <Text style={styles.selectText} numberOfLines={1}>
            {value}
          </Text>
        </View>
      )}
    />
  )
}

export default function NewTournament() {
  const desktop = useDesktop()
  const [, setError] = useToastError()
  const [club, setClub] = useState<MyClub | null>(null)
  const [clubs, setClubs] = useState<MyClub[]>([])
  const [noClub, setNoClub] = useState(false)
  const [courts, setCourts] = useState<Court[]>([])
  const [tenupOn, setTenupOn] = useState(false)
  const [past, setPast] = useState<Tournament[]>([])
  const [allPast, setAllPast] = useState(false)
  const [mode, setMode] = useState<Mode>('new')

  // Récap
  const [name, setName] = useState('')
  const [startsOn, setStartsOn] = useState(nextSaturday())
  const [endsOn, setEndsOn] = useState(nextSaturday())
  const [homologation, setHomologation] = useState('')
  const [events, setEvents] = useState<RecapEvent[]>([])
  const [courtIds, setCourtIds] = useState<string[]>([])
  const [dayStartsAt, setDayStartsAt] = useState(DAY_START)
  const [dayEndsAt, setDayEndsAt] = useState(DAY_END)
  const [badge, setBadge] = useState<string | null>(null)
  const [origin, setOrigin] = useState<{ source: 'TENUP'; sourceUrl: string } | undefined>()

  // Départs
  const [link, setLink] = useState('')
  const [fiche, setFiche] = useState<TenupFiche | null>(null)
  const [reading, setReading] = useState(false)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ category: string; gender: Gender } | null>(null)
  const [busy, setBusy] = useState(false)

  const window = minutes(dayEndsAt) - minutes(dayStartsAt)
  const suggested = (e: Pick<EventInput, 'maxTeams' | 'matchFormat'>) =>
    formatsFor(e, courtIds.length, window)[0]?.id ?? null
  const withSuggestion = (e: Omit<RecapEvent, 'drawFormat' | 'tag'>): RecapEvent => ({
    ...e,
    drawFormat: suggested(e),
    tag: 'suggested',
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: chargement unique à l'ouverture
  useEffect(() => {
    ;(async () => {
      const { data } = await api.GET('/clubs')
      if (data && data.length === 0) return setNoClub(true)
      const saved = await storage.get(CURRENT_CLUB)
      const mine = (data ?? []).filter((c) => c.roles.some((r) => r !== 'ASSISTANT'))
      const chosen = mine.find((c) => c.id === saved) ?? mine[0] ?? null
      setClubs(mine)
      if (!chosen) return setError(tr('tournoiNouveau.ilFautEtreAdmin'))
      await openClub(chosen)
    })()
  }, [])

  /** Pistes et tournois passés du club où se joue le tournoi. */
  async function openClub(chosen: MyClub) {
    setClub(chosen)
    const [list, status, tournaments] = await Promise.all([
      api.GET('/clubs/{clubId}/courts', { params: { path: { clubId: chosen.id } } }),
      api.GET('/tenup/status').catch(() => ({ data: undefined })),
      api.GET('/clubs/{clubId}/tournaments', { params: { path: { clubId: chosen.id } } }),
    ])
    const active = (list.data ?? []).filter((c) => c.active)
    setCourts(active)
    setCourtIds(active.map((c) => c.id))
    setTenupOn(!!status.data?.enabled)
    // Du plus récent au plus ancien (« Refaire le dernier » prend le premier)
    const mineHere = [...(tournaments.data ?? [])].sort((a, b) =>
      b.startsOn.localeCompare(a.startsOn),
    )
    setPast(mineHere)
    if (mineHere[0]) chooseCopy(mineHere[0].id, mineHere[0])
  }

  /** Autre club : les pistes et les épreuves du précédent ne valent plus. */
  async function changeClub(id: string) {
    const next = clubs.find((c) => c.id === id)
    if (!next || next.id === club?.id) return
    await chooseClub(id)
    chooseNew()
    await openClub(next)
  }

  function reset(next: Mode) {
    setMode(next)
    setBadge(null)
    setOrigin(undefined)
    setHomologation('')
    setCourtIds(courts.map((c) => c.id))
    setDayStartsAt(DAY_START)
    setDayEndsAt(DAY_END)
    if (next !== 'copy') setSourceId(null)
  }

  /** Refaire un tournoi passé : épreuves, pistes, horaires et formats repris ; nouvelle date. */
  async function chooseCopy(id: string, known?: Tournament) {
    reset('copy')
    setSourceId(id)
    const { data } = await api.GET('/tournaments/{tournamentId}', {
      params: { path: { tournamentId: id } },
    })
    if (!data) return
    const span = daysBetween(data.startsOn, data.endsOn)
    const start = nextSaturday()
    setName(known?.name ?? data.name)
    setStartsOn(start)
    setEndsOn(addDays(start, span))
    setDayStartsAt(data.dayStartsAt)
    setDayEndsAt(data.dayEndsAt)
    const stillActive = new Set(courts.map((c) => c.id))
    setCourtIds(stillActive.size ? data.courtIds.filter((c) => stillActive.has(c)) : data.courtIds)
    setBadge(tr('tournoiNouveau.copie', { name: data.name.toUpperCase() }))
    setEvents(
      data.events.map((e) => {
        // « Qualif + final » n'est plus proposée : une copie qui la porte repart sans formule
        const drawFormat = e.drawFormat?.startsWith('QUALIF-') ? null : e.drawFormat
        return {
          key: keyOf(e.category, e.gender),
          category: e.category,
          gender: e.gender,
          ageGroup: e.ageGroup,
          matchFormat: e.matchFormat,
          maxTeams: e.maxTeams,
          blockedSpots: e.blockedSpots,
          priceCents: e.priceCents,
          drawFormat,
          tag: drawFormat ? 'copied' : null,
        }
      }),
    )
  }

  function chooseNew() {
    reset('new')
    setName('')
    setEndsOn(startsOn)
    setEvents([])
  }

  function chooseTenup() {
    reset('tenup')
    setName('')
    setEvents([])
    setFiche(null)
  }

  async function readFiche() {
    if (!link.trim()) return
    setReading(true)
    const { data, error } = await api.GET('/tenup/tournament', {
      params: { query: { url: link.trim() } },
    })
    setReading(false)
    if (!data) return setError(errorMessage(error))
    setFiche(data)
    setName(data.name)
    setStartsOn(data.startsOn)
    setEndsOn(data.endsOn)
    setOrigin({ source: 'TENUP', sourceUrl: data.sourceUrl })
    setBadge(tr('tournoiNouveau.depuisTenUp'))
    const seen = new Set<string>()
    setEvents(
      data.events
        .filter(
          (e) => !seen.has(keyOf(e.category, e.gender)) && seen.add(keyOf(e.category, e.gender)),
        )
        .map((e) =>
          withSuggestion({
            ...blankEvent(e.category, e.gender),
            // Plafond et tarif de la fiche quand elle les donne
            ...(e.maxTeams && { maxTeams: e.maxTeams }),
            ...(e.priceCents !== null && { priceCents: e.priceCents }),
          }),
        ),
    )
  }

  const toggle = (category: string, gender: Gender) => {
    const key = keyOf(category, gender)
    setEvents((list) =>
      list.some((e) => e.key === key)
        ? list.filter((e) => e.key !== key)
        : [...list, withSuggestion(blankEvent(category, gender))],
    )
  }
  const update = (key: string, patch: Partial<RecapEvent>) =>
    setEvents((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)))

  // Nom proposé (départ « Nouveau ») : « P100 du 7 février »
  const autoName = events[0]
    ? tr('tournoiNouveau.texte', { category: events[0].category, startsOn: dayMonth(startsOn) })
    : tr('ja.nouveauTournoi')
  const finalName = name.trim() || autoName

  async function create() {
    if (!club || !events.length) return
    setBusy(true)
    const { data, error } = await api.POST('/clubs/{clubId}/tournaments', {
      params: { path: { clubId: club.id } },
      body: {
        name: finalName,
        startsOn,
        // Dates ISO : l'ordre alphabétique est l'ordre chronologique
        endsOn: [startsOn, endsOn].sort()[1] ?? startsOn,
        homologationNumber: homologation.trim() || null,
        courtIds,
        dayStartsAt,
        dayEndsAt,
        events: events.map(({ key: _k, tag: _t, ...e }) => e),
        ...(origin && { origin }),
      },
    })
    setBusy(false)
    if (!data) return setError(errorMessage(error))
    router.replace({ pathname: '/tournoi/[id]', params: { id: data.id } })
  }

  const starts = (
    <View style={styles.starts}>
      {club ? (
        <View style={styles.where}>
          <Text style={styles.label}>{tr('sansClub.ouClub')}</Text>
          <View style={styles.chips}>
            {clubs.length > 1 ? (
              <Choices
                size="petit"
                options={clubs.map((c) => ({ value: c.id, label: c.name }))}
                value={club.id}
                onChange={changeClub}
              />
            ) : (
              <Text style={styles.okText}>{club.name}</Text>
            )}
          </View>
          <Text
            accessibilityRole="link"
            style={styles.link}
            onPress={() => router.push('/club-provisoire')}
          >
            {tr('sansClub.autreClub')}
          </Text>
        </View>
      ) : null}
      {tenupOn ? (
        <Start
          n={1}
          icon={Link2}
          title={tr('tournoiNouveau.collerLienTenUp')}
          on={mode === 'tenup'}
          onPress={chooseTenup}
        >
          <View style={styles.row}>
            <View style={styles.grow}>
              <Field
                label={tr('tournoiNouveau.lienFicheTenUp')}
                value={link}
                onChangeText={(t) => {
                  setLink(t)
                  setFiche(null)
                }}
                onSubmitEditing={readFiche}
                placeholder="https://tenup.fft.fr/tournoi/…"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={readFiche}
              disabled={!link.trim() || reading}
              style={[styles.smallBtn, (!link.trim() || reading) && styles.dim]}
            >
              <Text style={styles.smallBtnText}>
                {reading ? tr('tournoiNouveau.lecture') : tr('tournoiNouveau.lire')}
              </Text>
            </Pressable>
          </View>
          {fiche ? (
            <View style={styles.okRow}>
              <Icon icon={Check} size={16} color={colors.pisteHover} />
              <Text style={styles.okText}>
                {tr.n('tournoiNouveau.ficheLueEpreuve', fiche.events.length, { name: fiche.name })}
              </Text>
            </View>
          ) : null}
          <Text style={styles.help}>{tr('tournoiNouveau.lienEstSurFiche')}</Text>
        </Start>
      ) : null}
      <Start
        n={tenupOn ? 2 : 1}
        icon={Copy}
        title={
          past.length
            ? tr('tournoiNouveau.refaireDernierTournoi')
            : tr('tournoiNouveau.refaireTournoi')
        }
        on={mode === 'copy'}
        onPress={() => (past[0] ? chooseCopy(past[0].id, past[0]) : reset('copy'))}
      >
        {past.length ? (
          <>
            <View style={styles.pastList}>
              {(allPast ? past : past.slice(0, 2)).map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: sourceId === t.id }}
                  onPress={() => chooseCopy(t.id, t)}
                  style={[styles.past, sourceId === t.id && styles.pastOn]}
                >
                  <Radio on={sourceId === t.id} />
                  <View style={styles.grow}>
                    <Text style={styles.pastName}>{t.name}</Text>
                    <Text style={styles.help}>{longDate(t.startsOn)}</Text>
                  </View>
                </Pressable>
              ))}
              {past.length > 2 ? (
                <Text
                  accessibilityRole="button"
                  style={styles.link}
                  onPress={() => setAllPast(!allPast)}
                >
                  {allPast
                    ? tr('tournoiNouveau.voirMoins')
                    : tr('tournoiNouveau.voirTousTournoisPasses', { n: past.length })}
                </Text>
              ) : null}
            </View>
            <View style={styles.row}>
              <View style={styles.dateBox}>
                <DateInput
                  label={tr('tournoiNouveau.nouvelleDate')}
                  value={startsOn}
                  onChange={(d) => {
                    setEndsOn(addDays(d, daysBetween(startsOn, endsOn)))
                    setStartsOn(d)
                  }}
                />
              </View>
              <Text style={[styles.help, styles.alignEnd]}>
                {startsOn === endsOn
                  ? tr('tournoiNouveau.surJourCommeOriginal')
                  : tr('tournoiNouveau.jusqu', { endsOn: longDate(endsOn) })}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.help}>{tr('tournoiNouveau.aucunTournoiPasseDans')}</Text>
        )}
      </Start>
      <Start
        n={tenupOn ? 3 : 2}
        icon={Plus}
        title={tr('tournoiNouveau.nouveau')}
        on={mode === 'new'}
        onPress={chooseNew}
      >
        <View style={[styles.row, !desktop && styles.column]}>
          <View style={styles.dateBox}>
            <DateInput
              label={tr('ja.date')}
              value={startsOn}
              onChange={(d) => {
                setStartsOn(d)
                setEndsOn(d)
              }}
            />
          </View>
          <View style={styles.grow}>
            <Field
              label={tr('tournoiNouveau.nomFacultatif')}
              value={name}
              onChangeText={setName}
              placeholder={autoName}
            />
          </View>
        </View>
        <Text style={styles.label}>{tr('tournoiNouveau.epreuvesCocheCeQue')}</Text>
        {GENDERS.map((g) => (
          <View key={g.value} style={[styles.chipRow, !desktop && styles.column]}>
            <Text style={styles.chipGender}>{g.label}</Text>
            <View style={styles.chips}>
              {LEVELS.map((l) => {
                const on = events.some((e) => e.key === keyOf(l, g.value))
                return (
                  <Pressable
                    key={l}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${l} ${g.label}`}
                    onPress={() => toggle(l, g.value)}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    {on ? <Icon icon={Check} size={14} color={colors.blanc} /> : null}
                    <Text style={[styles.chipText, on && styles.white]}>{l}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ))}
        <Text style={styles.help}>{tr('tournoiNouveau.pastilleEpreuve16Paires')}</Text>
      </Start>
    </View>
  )

  const recap = (
    <View style={[styles.recap, desktop && styles.recapDesk]}>
      <Text style={styles.label}>{tr('tournoiNouveau.recap')}</Text>
      {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      <Text style={styles.recapTitle}>{finalName}</Text>
      <Text style={styles.recapMeta}>
        {startsOn === endsOn ? longDate(startsOn) : `${longDate(startsOn)} → ${longDate(endsOn)}`}
      </Text>
      <Field
        label={tr('tournoiNouveau.homologationOptionnel')}
        value={homologation}
        onChangeText={setHomologation}
        placeholder={tr('tournoiNouveau.quandLigueValide')}
      />
      <View style={styles.events}>
        {events.length === 0 ? (
          <Text style={[styles.help, styles.pad]}>
            {tr('tournoiNouveau.aucuneEpreuvePourInstant')}
          </Text>
        ) : null}
        {events.map((e) => {
          const options = formatsFor(e, courtIds.length, window)
          const chosen = options.find((f) => f.id === e.drawFormat)
          return (
            <View key={e.key} style={styles.event}>
              <View style={styles.eventHead}>
                <Text style={styles.eventCat}>{e.category}</Text>
                <Text style={styles.eventName}>{GENDER_LABEL[e.gender as Gender]}</Text>
                {e.tag ? (
                  <Text style={[styles.tag, e.tag === 'suggested' && styles.tagBlue]}>
                    {e.tag &&
                      tr(
                        e.tag === 'suggested' ? 'tournoiNouveau.suggere' : 'tournoiNouveau.repris',
                      )}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('tournoiNouveau.retirer', {
                    category: e.category,
                    gender: GENDER_LABEL[e.gender as Gender],
                  })}
                  onPress={() => setEvents(events.filter((x) => x.key !== e.key))}
                  style={styles.remove}
                >
                  <Icon icon={X} size={14} color={colors.grisTexte} />
                </Pressable>
              </View>
              <View style={styles.selects}>
                <Select
                  value={
                    chosen?.label ??
                    (e.drawFormat ? e.drawFormat : tr('tournoiNouveau.formatChoisir'))
                  }
                  items={options.slice(0, 6).map((f, i) => ({
                    label:
                      i === 0
                        ? tr('tournoiNouveau.suggere2', { label: tr.label(f.label) })
                        : tr.label(f.label),
                    detail: tr('tournoiNouveau.matchsGarantisParPaire', {
                      matches: f.matches,
                      guaranteed: f.minMatches,
                      hours: f.fits ? '' : tr('tournoiNouveau.depasseHoraire'),
                    }),
                    selected: f.id === e.drawFormat,
                    onPress: () =>
                      update(e.key, {
                        drawFormat: f.id,
                        tag: i === 0 ? 'suggested' : null,
                      }),
                  }))}
                />
                <Select
                  value={tr.n('ja.paires', e.maxTeams)}
                  items={TEAMS.map((n) => ({
                    label: tr.n('ja.paires', n),
                    selected: n === e.maxTeams,
                    onPress: () => {
                      const next = { ...e, maxTeams: n }
                      update(e.key, {
                        maxTeams: n,
                        ...(e.tag === 'suggested' && { drawFormat: suggested(next) }),
                      })
                    },
                  }))}
                />
              </View>
            </View>
          )
        })}
      </View>
      {adding ? (
        <View style={styles.adding}>
          <Choices
            size="petit"
            options={LEVELS.map((l) => ({ value: l, label: l }))}
            value={adding.category as (typeof LEVELS)[number]}
            onChange={(category) => setAdding({ ...adding, category })}
          />
          <Choices
            size="petit"
            options={GENDERS}
            value={adding.gender}
            onChange={(gender) => setAdding({ ...adding, gender })}
          />
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (!events.some((x) => x.key === keyOf(adding.category, adding.gender)))
                  setEvents([...events, withSuggestion(blankEvent(adding.category, adding.gender))])
                setAdding(null)
              }}
              style={styles.smallBtn}
            >
              <Text style={styles.smallBtnText}>{tr('common.add')}</Text>
            </Pressable>
            <Text accessibilityRole="button" style={styles.link} onPress={() => setAdding(null)}>
              {tr('common.cancel')}
            </Text>
          </View>
        </View>
      ) : (
        <Text
          accessibilityRole="button"
          style={styles.link}
          onPress={() => setAdding({ category: 'P100', gender: 'MEN' })}
        >
          {tr('tournoiNouveau.ajouterEpreuve')}
        </Text>
      )}
      <Text style={styles.label}>{tr('tournoiNouveau.regleParDefautModifiable')}</Text>
      <Text style={styles.line}>
        {tr('tournoiNouveau.pistes', {
          club: courtIds.length
            ? tr.n('ja.piste', courtIds.length)
            : tr('tournoiNouveau.aucuneAjouterDansClub'),
        })}
      </Text>
      <Text style={styles.line}>
        {tr('tournoiNouveau.journee', {
          from: dayStartsAt.replace(':', 'h'),
          to: dayEndsAt.replace(':', 'h'),
        })}
      </Text>
      <Text style={styles.line}>{tr('tournoiNouveau.inscriptionsLigneOuvertesQuand')}</Text>
      <View style={styles.grow} />
      <Pressable
        accessibilityRole="button"
        onPress={create}
        disabled={!events.length || busy}
        style={[styles.cta, (!events.length || busy) && styles.ctaOff]}
      >
        <Text style={styles.ctaText}>
          {busy ? tr('ja.creation') : tr('tournoiNouveau.creerTournoi')}
        </Text>
      </Pressable>
      <Text style={[styles.help, styles.center]}>
        {tr('tournoiNouveau.brouillonRienEstPublie')}
      </Text>
    </View>
  )

  const locked = noClub ? { pointerEvents: 'none' as const, style: styles.locked } : null

  if (desktop)
    return (
      <View style={styles.page}>
        <PageHeader
          kicker={club ? tr('tournoiNouveau.3FaconsCommencer', { name: club.name }) : ' '}
          title={tr('ja.nouveauTournoi')}
        >
          <Text accessibilityRole="link" style={styles.link} onPress={() => router.back()}>
            {tr('common.cancel')}
          </Text>
        </PageHeader>
        {noClub ? <NeedClub desktop /> : null}
        <View style={[styles.body, locked?.style]} pointerEvents={locked?.pointerEvents ?? 'auto'}>
          <ScrollView style={styles.grow} contentContainerStyle={styles.left}>
            {starts}
          </ScrollView>
          <ScrollView style={styles.side} contentContainerStyle={styles.sideContent}>
            {recap}
          </ScrollView>
        </View>
      </View>
    )

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.mobile}>
        <Title>{tr('tournoiNouveau.nouveauTournoi')}</Title>
        {noClub ? <NeedClub desktop={false} /> : null}
        <View
          style={[styles.mobileBody, locked?.style]}
          pointerEvents={locked?.pointerEvents ?? 'auto'}
        >
          {starts}
          {recap}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  where: { gap: 8, paddingBottom: 16 },
  page: { flex: 1, backgroundColor: colors.papier },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { paddingHorizontal: 32, paddingVertical: 24 },
  side: {
    width: 400,
    flexGrow: 0,
    backgroundColor: colors.blanc,
    borderLeftWidth: 4,
    borderColor: colors.encre,
  },
  sideContent: { flexGrow: 1 },
  mobile: { padding: 16, gap: 16 },
  mobileBody: { gap: 16 },
  locked: { opacity: 0.35 },
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  column: { flexDirection: 'column', alignItems: 'stretch' },
  dim: { opacity: 0.4 },
  center: { textAlign: 'center' },
  pad: { paddingVertical: 12 },
  white: { color: colors.blanc },
  alignEnd: { paddingBottom: 12 },
  fieldWrap: { gap: 6 },
  dateBox: { width: 280, maxWidth: '100%' },
  label: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
  help: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 18, color: colors.grisTexte },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  starts: { gap: 14, maxWidth: 900 },
  start: { padding: 18, borderWidth: 1.5, borderColor: colors.encre },
  startOn: {
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.pisteHover,
    boxShadow: '4px 4px 0 #111',
  },
  startHead: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.pisteHover },
  startIcon: {
    width: 44,
    height: 44,
    borderWidth: 2,
    borderColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startIconOn: { backgroundColor: colors.pisteHover, borderColor: colors.pisteHover },
  startTitle: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  startBody: { paddingTop: 18, paddingLeft: 100, gap: 14 },
  smallBtn: {
    height: 46,
    paddingHorizontal: 18,
    justifyContent: 'center',
    backgroundColor: colors.encre,
  },
  smallBtnText: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  okText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.pisteHover },
  pastList: { gap: 6 },
  past: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: colors.encre,
  },
  pastOn: { backgroundColor: '#E3EEF7', borderColor: colors.pisteHover },
  pastName: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chipGender: {
    width: 110,
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    height: 36,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  chipOn: { backgroundColor: colors.pisteHover, borderColor: colors.pisteHover },
  chipText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  recap: {
    padding: 20,
    gap: 14,
    backgroundColor: colors.blanc,
    borderWidth: 2,
    borderColor: colors.encre,
  },
  recapDesk: { flex: 1, padding: 24, borderWidth: 0 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#E3EEF7',
    color: colors.pisteHover,
    fontFamily: fonts.monoBold,
    fontSize: 11,
  },
  recapTitle: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 38,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  recapMeta: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  events: { borderTopWidth: 1.5, borderColor: colors.encre },
  event: { paddingVertical: 10, gap: 8, borderBottomWidth: 1.5, borderColor: colors.encre },
  eventHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eventCat: { fontFamily: fonts.display, fontSize: 22, color: colors.pisteHover },
  eventName: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    backgroundColor: '#EDEBE5',
    color: '#333333',
    fontFamily: fonts.monoBold,
    fontSize: 11,
  },
  tagBlue: { backgroundColor: '#E3EEF7', color: colors.pisteHover },
  remove: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#BBBBBB',
  },
  selects: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  select: {
    height: 32,
    maxWidth: 240,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  selectOpen: { borderColor: colors.pisteHover, backgroundColor: '#E3EEF7' },
  selectText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  adding: {
    gap: 8,
    padding: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.encre,
  },
  line: { fontFamily: fonts.monoMedium, fontSize: 13, lineHeight: 19, color: colors.encre },
  cta: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.encre,
  },
  ctaOff: { backgroundColor: colors.grisClair },
  ctaText: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
})
