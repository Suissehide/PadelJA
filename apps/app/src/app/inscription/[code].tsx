import { Button, Choices, colors, Field, fonts, rules } from '@padelja/design-system'
import type { AvailabilitySlots, RegistrationPage } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AvailabilityEditor } from '@/components/AvailabilityEditor'
import { ClubBrandBar, PoweredBy } from '@/components/ClubBrand'
import { api, errorMessage } from '@/lib/api'
import { payOnline } from '@/lib/payments'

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
const euros = (cents: number) =>
  cents ? `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0 })} € par paire` : ''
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
  n,
  value,
  onChange,
}: {
  n: number
  value: Player
  onChange: (p: Player) => void
}) {
  const set = (k: keyof Player) => (v: string) => onChange({ ...value, [k]: v })
  return (
    <View style={styles.block}>
      <Text style={styles.kicker}>JOUEUR {n}</Text>
      <Field
        label="Licence FFT"
        value={value.licence}
        onChangeText={set('licence')}
        keyboardType="number-pad"
      />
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
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [availability, setAvailability] = useState('')
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlots>(null)
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState<{
    status: string
    waitlistRank: number | null
    manageUrl: string
    paymentDue: boolean
  } | null>(null)
  const openedAt = useRef(Date.now())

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

  async function submit() {
    if (!event) return
    setError(null)
    setSending(true)
    const res = await api.POST('/public/events/{eventId}/registrations', {
      params: { path: { eventId: event.id } },
      body: {
        players: players.map((p) => ({
          licence: p.licence,
          lastName: p.lastName,
          firstName: p.firstName,
          sex: p.sex,
          birthYear: p.birthYear ? Number(p.birthYear) : null,
          ranking: p.ranking ? Number(p.ranking) : null,
        })) as never,
        email: email.trim(),
        phone: phone.trim(),
        availability,
        availabilitySlots,
        consent: consent as true,
        website,
        elapsedMs: Date.now() - openedAt.current,
      },
    })
    setSending(false)
    if (res.data) setDone(res.data)
    else setError(errorMessage(res.error))
    load()
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ClubBrandBar brand={page?.brand} />
        {page ? (
          <>
            <Text style={styles.kicker}>
              {page.tournament.name.toUpperCase()} · {page.tournament.clubName.toUpperCase()}
            </Text>
            <Text style={styles.title}>
              {done?.status === 'WAITLIST' ? 'En liste d’attente' : 'S’inscrire'}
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
              <Text style={styles.bigTitle}>Inscription enregistrée</Text>
            )}
            <Text style={styles.meta}>
              {done.status === 'WAITLIST'
                ? 'L’épreuve est complète : tu seras prévenu si une place se libère.'
                : done.paymentDue
                  ? 'Ta place est réservée : règle l’inscription pour la garder.'
                  : 'Un e-mail de confirmation part au capitaine.'}{' '}
              Garde ce lien pour modifier ton contact ou te désister :
            </Text>
            {done.paymentDue ? (
              <Button
                label="Payer l’inscription →"
                onPress={() => payOnline(done.manageUrl.split('/').pop() ?? '', setError)}
              />
            ) : null}
            <Link
              href={{
                pathname: '/inscription/gerer/[token]',
                params: { token: done.manageUrl.split('/').pop() ?? '' },
              }}
              style={styles.link}
            >
              Gérer mon inscription
            </Link>
            <Link
              href={{ pathname: '/t/[code]', params: { code: code.toUpperCase() } }}
              style={styles.link}
            >
              Page du tournoi
            </Link>
          </View>
        ) : page ? (
          <>
            {page.tournament.refundPolicy ? (
              <Text style={styles.meta}>{page.tournament.refundPolicy}</Text>
            ) : null}
            <Text style={styles.section}>ÉPREUVE</Text>
            {page.events.map((e) => (
              <Pressable
                key={e.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: e.id === eventId, disabled: !e.open }}
                disabled={!e.open}
                onPress={() => {
                  setEventId(e.id)
                  // Sexe proposé selon l'épreuve : Dames, Messieurs, Mixte (un homme, une femme)
                  const a: Sex = e.gender === 'WOMEN' ? 'F' : 'M'
                  const b: Sex = e.gender === 'MEN' ? 'M' : 'F'
                  setPlayers(([p, q]) => [
                    { ...p, sex: a },
                    { ...q, sex: b },
                  ])
                }}
                style={[styles.event, e.id === eventId && styles.eventOn]}
              >
                <View style={styles.grow}>
                  <Text style={[styles.eventName, e.id === eventId && styles.on]}>{e.label}</Text>
                  <Text style={[styles.meta, e.id === eventId && styles.on]}>
                    {!e.open
                      ? 'Inscriptions closes'
                      : e.closesAt
                        ? `Jusqu’au ${day(e.closesAt)}`
                        : 'Inscriptions ouvertes'}
                    {e.priceCents ? ` · ${euros(e.priceCents)}` : ''}
                    {e.cutAt ? ` · cut le ${day(e.cutAt)}, paires retenues au poids` : ''}
                  </Text>
                </View>
                <Text style={[styles.spots, e.id === eventId && styles.on]}>
                  {e.freeSpots
                    ? `${e.freeSpots} place${e.freeSpots > 1 ? 's' : ''}`
                    : `Complet · ${e.waitlist} en attente`}
                </Text>
              </Pressable>
            ))}

            {event ? (
              <>
                {players.map((p, i) => (
                  <PlayerFields
                    // biome-ignore lint/suspicious/noArrayIndexKey: joueur 1 et joueur 2
                    key={i}
                    n={i + 1}
                    value={p}
                    onChange={(v) =>
                      setPlayers(players.map((x, j) => (j === i ? v : x)) as [Player, Player])
                    }
                  />
                ))}
                <View style={styles.block}>
                  <Text style={styles.kicker}>CAPITAINE</Text>
                  <Field
                    label="E-mail"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <Field
                    label="Mobile"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                  />
                  <Field
                    label="Disponibilités (facultatif)"
                    value={availability}
                    onChangeText={setAvailability}
                    placeholder="Ex. pas avant 10 h le samedi"
                  />
                  <AvailabilityEditor value={availabilitySlots} onChange={setAvailabilitySlots} />
                </View>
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
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consent }}
                  onPress={() => setConsent(!consent)}
                  style={styles.consent}
                >
                  <Text style={styles.box}>{consent ? '■' : '□'}</Text>
                  <Text style={[styles.meta, styles.grow]}>
                    Vos données servent uniquement à organiser ce tournoi (inscription, tableaux,
                    convocations, classement transmis à la FFT) et sont anonymisées 24 mois après
                    (les résultats restent, sans nom). Sur les pages publiques, le nom des moins de
                    15 ans est réduit à « Prénom N. » ; chacun peut demander au juge-arbitre de
                    masquer son nom.
                  </Text>
                </Pressable>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Button
                  label={
                    sending
                      ? 'Envoi…'
                      : event.freeSpots
                        ? 'S’inscrire'
                        : 'S’inscrire en liste d’attente'
                  }
                  arrow
                  disabled={sending || !consent}
                  onPress={submit}
                />
              </>
            ) : null}
          </>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}
        <PoweredBy brand={page?.brand} />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
  kicker: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.7, color: colors.grisTexte },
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
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 2,
    borderColor: colors.encre,
    padding: 12,
  },
  eventOn: { backgroundColor: colors.piste, borderColor: colors.piste },
  on: { color: colors.papier },
  big: { fontFamily: fonts.monoMedium, fontSize: 16, lineHeight: 22, color: colors.encre },
  bigTitle: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  eventName: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.piste,
    textTransform: 'uppercase',
  },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  rank: { fontFamily: fonts.display, fontSize: 120, lineHeight: 124, color: colors.piste },
  spots: { fontFamily: fonts.display, fontSize: 22, color: colors.encre, textAlign: 'right' },
  meta: { fontFamily: fonts.mono, fontSize: 13, color: colors.grisTexte },
  consent: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  box: { fontFamily: fonts.monoBold, fontSize: 20, color: colors.encre },
  trap: { position: 'absolute', left: -10_000, width: 1, height: 1, opacity: 0 },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
  error: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.alerte },
})
