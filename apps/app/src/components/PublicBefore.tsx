import {
  Button,
  CalendarDays,
  Check,
  colors,
  fonts,
  Icon,
  ListOrdered,
  QrCard,
  rules,
  Trophy,
} from '@padelja/design-system'
import type { PublicLive, RegistrationPage } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { SpotWatchButton } from '@/components/SpotWatchButton'
import { api } from '@/lib/api'
import { API_URL } from '@/lib/auth'
import { useT } from '@/lib/i18n'

const STARTED = new Set(['IN_PROGRESS', 'FINISHED', 'WALKOVER'])
export const BEFORE = new Set([
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'DRAWS_PUBLISHED',
])

/** Tournoi pas encore commencé : ni match joué ni match en cours (maquette Web · Joueur JV). */
export function isBefore(view: PublicLive) {
  return BEFORE.has(view.tournament.status) && !view.matches.some((m) => STARTED.has(m.status))
}

/** « Dans 2 jours », « Demain », « Aujourd'hui » jusqu'au premier jour du tournoi. */
export function useCountdown(startsOn: string) {
  const tr = useT()
  const today = new Date()
  const start = new Date(`${startsOn}T12:00:00`)
  const days = Math.round(
    (start.getTime() - new Date(today.toDateString()).getTime() - 12 * 3600e3) / 86400e3,
  )
  if (days <= 0) return tr('public.today')
  if (days === 1) return tr('public.tomorrow')
  return tr('public.inDays', { n: days })
}

/** Épreuves et places restantes (page d'inscription publique). */
export function useRegistrationPage(code: string) {
  const [page, setPage] = useState<RegistrationPage | null>(null)
  useEffect(() => {
    api
      .GET('/public/tournaments/{code}/registration', { params: { path: { code } } })
      .then(({ data }) => setPage(data ?? null))
  }, [code])
  return page
}

type Step = { date: string; title: string; hint: string; state: 'done' | 'next' | 'todo' }

/**
 * Onglet « Avant le tournoi » (JV1) : calendrier des étapes à gauche, remplissage des épreuves à
 * droite. La page se remplit ensuite au fil du tournoi.
 */
export function PublicBefore({ view, desktop }: { view: PublicLive; desktop: boolean }) {
  const tr = useT()
  const t = view.tournament
  const reg = useRegistrationPage(t.code)
  const day = (iso: string) =>
    tr.date(iso, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  const open = t.status === 'REGISTRATION_OPEN'
  const drawn = t.status === 'DRAWS_PUBLISHED'
  const steps: Step[] = [
    {
      date: '',
      title: tr('public.step.registration'),
      hint: open ? tr('public.step.registrationOpen') : tr('public.step.registrationClosed'),
      state: open ? 'next' : t.status === 'DRAFT' ? 'todo' : 'done',
    },
    {
      date: '',
      title: tr('public.step.draw'),
      hint: tr('public.step.drawHint'),
      state: drawn ? 'done' : open || t.status === 'DRAFT' ? 'todo' : 'next',
    },
    {
      date: '',
      title: tr('public.step.convocations'),
      hint: tr('public.step.convocationsHint'),
      state: drawn ? 'next' : 'todo',
    },
    {
      date: day(t.startsOn),
      title: tr('public.step.firstMatches'),
      hint: tr('public.step.firstMatchesHint'),
      state: 'todo',
    },
    {
      date: day(t.endsOn),
      title: tr('public.step.finals'),
      hint: tr('public.step.finalsHint'),
      state: 'todo',
    },
  ]
  const calendar = (
    <View style={[styles.col, desktop && styles.colDesk]}>
      <Text style={styles.band}>{tr('public.before.calendar').toUpperCase()}</Text>
      {/* Sans espace entre les étapes : le trait de chaque étape rejoint la suivante */}
      <View>
        {steps.map((s, i) => (
          <View key={s.title} style={styles.step}>
            <View style={styles.rail}>
              {/* Trait au-dessus du carré : le carré se cale sur le titre, sous la date éventuelle */}
              <View
                style={[styles.lineTop, { height: s.date ? 19 : 1 }, !i && styles.lineHidden]}
              />
              <View
                style={[
                  styles.dot,
                  s.state === 'done' && styles.dotDone,
                  s.state === 'next' && styles.dotNext,
                ]}
              >
                {s.state === 'done' ? (
                  <Icon icon={Check} size={12} color={colors.blanc} strokeWidth={3} />
                ) : null}
              </View>
              {i < steps.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.stepBody}>
              {s.date ? <Text style={styles.stepDate}>{s.date.toUpperCase()}</Text> : null}
              <Text style={[styles.stepTitle, s.state === 'next' && styles.next]}>{s.title}</Text>
              <Text style={styles.stepHint}>{s.hint}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  )
  const events = (
    <View style={[styles.col, desktop && styles.colDesk]}>
      <Text style={styles.band}>{tr('public.before.events').toUpperCase()}</Text>
      {(reg?.events ?? []).map((e) => {
        const n = Math.max(0, e.maxTeams - e.freeSpots)
        const full = e.open && e.freeSpots <= 0
        return (
          <View key={e.id} style={styles.event}>
            <View style={styles.eventHead}>
              <Text style={styles.eventTitle}>{tr.label(e.label)}</Text>
              <Text style={[styles.eventState, (full || !e.open) && styles.bad]}>
                {(e.cancelled
                  ? tr('public.event.cancelled')
                  : !e.open
                    ? tr('public.event.closed')
                    : full
                      ? tr('public.event.full')
                      : tr('public.event.open')
                ).toUpperCase()}
              </Text>
            </View>
            <View style={styles.bar}>
              <View
                style={[styles.fill, { width: `${Math.min(100, (n / (e.maxTeams || 1)) * 100)}%` }]}
              />
            </View>
            <Text style={styles.eventMeta}>
              {tr('public.event.filled', {
                n,
                max: e.maxTeams,
                free: Math.max(0, e.freeSpots),
              })}
              {e.priceCents
                ? ` · ${tr('public.perPlayer', {
                    price: tr.money(e.priceCents),
                  })}`
                : ''}
            </Text>
            {e.open ? (
              <View style={styles.eventAction}>
                <Button
                  label={full ? tr('public.event.waitlist') : tr('public.event.register')}
                  variant={full ? 'contour' : 'noir'}
                  arrow={!full}
                  onPress={() =>
                    router.push({ pathname: '/inscription/[code]', params: { code: t.code } })
                  }
                />
                {full ? <SpotWatchButton eventId={e.id} /> : null}
              </View>
            ) : null}
          </View>
        )
      })}
    </View>
  )
  return (
    <View style={[styles.wrap, desktop ? styles.wrapDesk : styles.wrapPhone]}>
      <View style={desktop ? styles.main : null}>
        <View style={styles.head}>
          <Text style={styles.h2}>{tr('public.before.title')}</Text>
          {desktop ? (
            <Text style={styles.band}>{tr('public.before.hint').toUpperCase()}</Text>
          ) : null}
        </View>
        <View style={[styles.cols, desktop && styles.colsDesk]}>
          {calendar}
          {events}
        </View>
      </View>
      <View style={desktop ? styles.side : styles.sidePhone}>
        {desktop ? (
          <View style={styles.promo}>
            <QrCard
              uri={`${API_URL}/public/tournaments/${t.code}/qr.png`}
              label={tr('common.tournamentPage')}
            />
            <View style={styles.grow}>
              <Text style={styles.promoTitle}>{tr('public.followPhone')}</Text>
              <Text style={styles.promoText}>{tr('public.followPhoneHint')}</Text>
            </View>
          </View>
        ) : null}
        <Button
          label={tr('public.addToCalendar')}
          variant="contour"
          icon={CalendarDays}
          onPress={() => Linking.openURL(`${API_URL}/public/tournaments/${t.code}/agenda.ics`)}
        />
      </View>
    </View>
  )
}

/** Ordre de jeu ou tableau pas encore publiés (JV2, JV3) : quand le contenu arrivera. */
export function PublicSoon({ kind, view }: { kind: 'schedule' | 'draw'; view: PublicLive }) {
  const tr = useT()
  const reg = useRegistrationPage(view.tournament.code)
  const pairs = (reg?.events ?? []).reduce((n, e) => n + Math.max(0, e.maxTeams - e.freeSpots), 0)
  return (
    <View style={styles.soon}>
      <Icon icon={kind === 'schedule' ? ListOrdered : Trophy} size={40} color={colors.grisTexte} />
      <Text style={styles.soonTitle}>
        {kind === 'schedule' ? tr('public.schedule.soon') : tr('public.draw.soon')}
      </Text>
      <Text style={styles.soonText}>
        {kind === 'schedule'
          ? tr('public.schedule.soonHint')
          : tr('public.draw.soonHint', { n: pairs })}
      </Text>
      <Button
        label={tr('public.addToCalendar')}
        variant="contour"
        icon={CalendarDays}
        onPress={() =>
          Linking.openURL(`${API_URL}/public/tournaments/${view.tournament.code}/agenda.ics`)
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 20 },
  wrapPhone: { marginHorizontal: 20 },
  wrapDesk: { flexDirection: 'row', gap: 0, flexGrow: 1 },
  main: {
    flex: 1,
    minWidth: 0,
    padding: 32,
    gap: 18,
    borderRightWidth: rules.ligne,
    borderColor: colors.encre,
  },
  side: { width: 400, padding: 28, gap: 14 },
  sidePhone: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  h2: { fontFamily: fonts.display, fontSize: 30, color: colors.encre, textTransform: 'uppercase' },
  band: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.7, color: colors.grisTexte },
  cols: { gap: 24 },
  colsDesk: { flexDirection: 'row' },
  // Sur téléphone les colonnes s'empilent : `flex: 1` les écraserait l'une sur l'autre
  col: { gap: 12 },
  colDesk: { flex: 1, minWidth: 0 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { width: 24, alignItems: 'center' },
  dot: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.encre },
  dotNext: { backgroundColor: colors.piste, borderColor: colors.piste },
  line: { flex: 1, width: 2, backgroundColor: colors.encre, minHeight: 16 },
  lineTop: { width: 2, backgroundColor: colors.encre },
  lineHidden: { backgroundColor: 'transparent' },
  stepBody: { flex: 1, gap: 4, paddingBottom: 16 },
  stepDate: { fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 14, color: colors.grisTexte },
  stepTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  next: { color: '#00599C' },
  stepHint: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: '#444444' },
  event: {
    gap: 10,
    padding: 16,
    backgroundColor: colors.blanc,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
  },
  eventHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  eventTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.encre },
  eventState: { fontFamily: fonts.monoBold, fontSize: 11, color: '#00599C' },
  bad: { color: colors.alerte },
  bar: { height: 10, borderWidth: rules.ligne, borderColor: colors.encre },
  fill: { height: '100%', backgroundColor: colors.piste },
  eventMeta: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
  eventAction: { alignItems: 'flex-start', gap: 8 },
  promo: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors.encre,
  },
  grow: { flex: 1 },
  promoTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.blanc,
    textTransform: 'uppercase',
  },
  promoText: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 17, color: colors.blanc },
  soon: {
    margin: 32,
    padding: 40,
    alignItems: 'center',
    gap: 14,
    borderWidth: rules.ligne,
    borderStyle: 'dashed',
    borderColor: '#888888',
  },
  soonTitle: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.encre,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  soonText: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#444444',
    textAlign: 'center',
    maxWidth: 520,
  },
})
