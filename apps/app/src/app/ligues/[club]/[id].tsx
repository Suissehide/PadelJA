import {
  ArrowUpRight,
  Button,
  ConfirmDialog,
  colors,
  Field,
  fonts,
  Meta,
  rules,
  useToastError,
} from '@padelja/design-system'
import { LEAGUE_SCORING_LABELS, type League } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { Fragment, useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage } from '@/components/ToolPage'
import { SwitchBar, useDesktop } from '@/components/WebShell'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { formatSets, parseSets } from '@/lib/league'

type Match = League['matches'][number]
type TabKey = 'classement' | 'calendrier' | 'equipes'

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const weekdayDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), {
    weekday: 'short',
    day: 'numeric',
    month: '2-digit',
  })
const played = (m: Match) => Boolean(m.sets || m.forfeit)

/** Gestion d'une ligue (PJA-75) : classement, calendrier avec saisie sur place, équipes et liens. */
export default function LeagueAdmin() {
  const { club, id } = useLocalSearchParams<{ club: string; id: string }>()
  const desktop = useDesktop()
  const [l, setL] = useState<League | null>(null)
  const [tab, setTab] = useState<TabKey>('classement')
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  const [withdrawing, setWithdrawing] = useState<string | null>(null)
  const [, setError] = useToastError()

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/leagues/{id}', { params: { path: { clubId: club, id } } })
      .then((res) => (res.data ? setL(res.data) : setError(errorMessage(res.error))))
  }, [club, id])
  useEffect(load, [load])

  const done = (res: { data?: League; error?: unknown }) =>
    res.data ? setL(res.data) : setError(errorMessage(res.error))
  const save = async (
    matchId: string,
    body: { sets: { a: number; b: number }[] | null; forfeit: string | null },
  ) => {
    done(
      await api.PUT('/clubs/{clubId}/leagues/{id}/matches/{matchId}', {
        params: { path: { clubId: club, id, matchId } },
        body,
      }),
    )
    setOpenMatch(null)
  }
  const setClosed = async (closed: boolean) =>
    done(
      await api.PUT('/clubs/{clubId}/leagues/{id}/status', {
        params: { path: { clubId: club, id } },
        body: { closed },
      }),
    )
  const withdraw = async (teamId: string) => {
    done(
      await api.POST('/clubs/{clubId}/leagues/{id}/teams/{teamId}/withdraw', {
        params: { path: { clubId: club, id, teamId } },
      }),
    )
    setWithdrawing(null)
  }
  const postpone = async (matchId: string, date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError(tr('ligues.reportDateFormatAaaa'))
    done(
      await api.PUT('/clubs/{clubId}/leagues/{id}/matches/{matchId}/date', {
        params: { path: { clubId: club, id, matchId } },
        body: { date },
      }),
    )
    setOpenMatch(null)
  }

  const back = {
    label: tr('ja.ligues'),
    onPress: () => router.push({ pathname: '/ligues/[club]', params: { club } }),
  }
  if (!l)
    return (
      <ToolPage back={back} title={tr('ja.ligue')}>
        <View />
      </ToolPage>
    )

  const name = (t: string) => l.teams.find((x) => x.id === t)?.name ?? t
  const weeks = [...new Set(l.matches.map((m) => m.week))].sort((a, b) => a - b)
  const weekDate = (w: number) =>
    l.matches
      .filter((m) => m.week === w && !m.postponedTo)
      .map((m) => m.date)
      .sort()[0] ??
    l.matches.find((m) => m.week === w)?.date ??
    l.startsOn
  // Journée en cours : la première qui a encore un match à jouer, sinon la dernière
  const current =
    weeks.find((w) => l.matches.some((m) => m.week === w && !played(m))) ?? weeks.at(-1) ?? 1
  const end = weeks.length ? weekDate(weeks.at(-1) ?? 1) : l.startsOn
  const toPlay = l.matches.filter((m) => !played(m)).length
  const pending = l.matches.filter((m) => !played(m) && m.proposal).length
  const withdrawn = (t: string) => l.teams.find((x) => x.id === t)?.withdrawn

  const state = (m: Match) =>
    m.forfeit ? (
      <Tag label={tr('ligues.forfait', { forfeit: name(m.forfeit) })} tone="late" />
    ) : m.sets ? (
      <Tag label={tr('ligues.confirme')} tone="plain" />
    ) : m.proposal ? (
      <Tag label={tr('ligues.confirmer')} tone="late" />
    ) : m.postponedTo ? (
      <Tag label={tr('ligues.reporte', { postponedTo: dayMonth(m.postponedTo) })} tone="done" />
    ) : (
      <Tag label={tr('ligues.saisir')} tone="called" />
    )

  const matchCard = (m: Match) => (
    <View key={m.id} style={styles.matchCard}>
      <View style={styles.between}>
        {state(m)}
        <Text style={cell.data}>{formatSets(m.sets ?? m.proposal?.sets)}</Text>
      </View>
      <Text style={styles.teams}>
        {name(m.a)}
        {'\n'}
        {name(m.b)}
      </Text>
      {!played(m) && m.proposal ? (
        <>
          <Meta>{tr('ligues.proposeParAttenteAdversaire', { by: name(m.proposal.by) })}</Meta>
          <View style={styles.inline}>
            <Button
              label={tr('ja.valider')}
              onPress={() => save(m.id, { sets: m.proposal?.sets ?? null, forfeit: null })}
            />
            <Button
              label={tr('ja.corriger')}
              variant="contour"
              onPress={() => {
                setTab('calendrier')
                setOpenMatch(m.id)
              }}
            />
          </View>
        </>
      ) : !played(m) ? (
        <Button
          label={tr('ligues.saisirScore')}
          onPress={() => {
            setTab('calendrier')
            setOpenMatch(m.id)
          }}
        />
      ) : null}
    </View>
  )

  const standings = (
    <View>
      <View style={[styles.standRow, styles.standHead]}>
        {['#', tr('ligues.equipe'), 'J', 'V', 'D', tr('ja.sets'), tr('ligues.pts')].map((h, i) => (
          <Text key={h} style={[styles.headText, i === 1 ? styles.grow : styles.num]}>
            {h.toUpperCase()}
          </Text>
        ))}
      </View>
      {l.standings.map((s, i) => (
        <View key={s.id} style={styles.standRow}>
          <Text style={[styles.rank, styles.num, i === 0 && styles.first]}>{i + 1}</Text>
          <View style={styles.grow}>
            <Text style={cell.name}>{s.name}</Text>
            {withdrawn(s.id) ? <Text style={cell.muted}>{tr('ligues.retiree')}</Text> : null}
          </View>
          <Text style={[cell.data, styles.num]}>{s.played}</Text>
          <Text style={[cell.data, styles.num]}>{s.wins}</Text>
          <Text style={[cell.data, styles.num]}>{s.losses}</Text>
          <Text style={[cell.data, styles.num]}>
            {s.setDiff >= 0 ? '+' : ''}
            {s.setDiff}
          </Text>
          <Text style={[styles.rank, styles.num]}>{s.points}</Text>
        </View>
      ))}
    </View>
  )

  const currentDay = (
    <View style={[styles.side, !desktop && styles.sidePhone]}>
      <Text style={styles.h2}>
        {tr('ligues.journee', { current, current2: weekdayDay(weekDate(current)) })}
      </Text>
      {l.matches.filter((m) => m.week === current).map(matchCard)}
    </View>
  )

  const breaksBefore = (date: string, prev: string) => l.breaks.filter((b) => b < date && b > prev)
  const calendar = (
    <View>
      {weeks.map((w, i) => {
        const date = weekDate(w)
        const prev = i ? weekDate(weeks[i - 1] ?? w) : ''
        return (
          <Fragment key={w}>
            {breaksBefore(date, prev).map((b) => (
              <View key={b} style={[styles.week, styles.truce]}>
                <Text style={[styles.weekTitle, styles.muted]}>{tr('ligues.treve')}</Text>
                <Text style={cell.muted}>{tr('ligues.pasMatchs', { b: weekdayDay(b) })}</Text>
              </View>
            ))}
            <View style={styles.week}>
              <View style={styles.weekHead}>
                <Text style={styles.weekTitle}>J{w}</Text>
                <Text style={cell.muted}>{weekdayDay(date)}</Text>
              </View>
              {l.matches
                .filter((m) => m.week === w)
                .map((m) => (
                  <MatchRow
                    key={m.id}
                    m={m}
                    name={name}
                    state={state(m)}
                    open={openMatch === m.id}
                    onToggle={() => setOpenMatch(openMatch === m.id ? null : m.id)}
                    onScore={(sets) => save(m.id, { sets, forfeit: null })}
                    onForfeit={(team) => save(m.id, { sets: null, forfeit: team })}
                    onPostpone={(date) => postpone(m.id, date)}
                    onError={(e) => setError(e)}
                  />
                ))}
            </View>
          </Fragment>
        )
      })}
    </View>
  )

  const teamsTab = (
    <View>
      <View style={styles.explain}>
        <Meta>{tr('ligues.chaqueEquipeSaisitSes')}</Meta>
      </View>
      {l.teams.map((t) => {
        const link = l.links.find((k) => k.id === t.id)
        return (
          <View key={t.id} style={styles.teamRow}>
            <View style={styles.grow}>
              <Text style={cell.name}>{t.name}</Text>
              <Text style={cell.muted}>{link?.email ?? tr('ligues.pasEMailEnvoie')}</Text>
              {link ? (
                <Text selectable style={styles.link} numberOfLines={1}>
                  {link.url}
                </Text>
              ) : null}
            </View>
            {link && Platform.OS === 'web' ? (
              <Button
                label={tr('share.copyLink')}
                variant="contour"
                onPress={() => navigator.clipboard?.writeText(link.url)}
              />
            ) : null}
            {t.withdrawn ? (
              <Tag label={tr('ligues.retiree')} tone="done" />
            ) : (
              <Button
                label={tr('ja.retirer')}
                variant="discret"
                onPress={() => setWithdrawing(t.id)}
              />
            )}
          </View>
        )
      })}
    </View>
  )

  const rule =
    l.endRule.kind === 'MANUAL'
      ? tr('ligues.finSaisonMain')
      : l.endRule.kind === 'POINTS'
        ? tr('ligues.finPremierPoints', { value: l.endRule.value })
        : tr('ligues.finMatchsJoues', { value: l.endRule.value })

  return (
    <ToolPage
      back={back}
      kicker={tr('ligues.equipesCode', {
        level: l.level ? `${l.level} · ` : '',
        n: l.teams.filter((t) => !t.withdrawn).length,
        startsOn: dayMonth(l.startsOn),
        end: dayMonth(end),
        code: l.code,
      })}
      title={l.name}
      actions={
        <>
          {l.closed ? <Tag label={tr('ligues.saisonTerminee')} tone="done" /> : null}
          <Button
            label={tr('ja.pagePublique')}
            iconRight={ArrowUpRight}
            variant="contour"
            onPress={() => router.push({ pathname: '/ligue/[code]', params: { code: l.code } })}
          />
          <Button
            label={l.closed ? tr('ligues.rouvrirSaison') : tr('ligues.cloreSaison')}
            variant="contour"
            onPress={() => setClosed(!l.closed)}
          />
        </>
      }
    >
      <View style={[styles.tabs, !desktop && styles.tabsPhone]}>
        <SwitchBar
          options={[
            { value: 'classement' as TabKey, label: tr('player.ranking') },
            { value: 'calendrier' as TabKey, label: tr('public.before.calendar') },
            { value: 'equipes' as TabKey, label: tr('ligues.equipesLiens') },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Text style={cell.muted}>
          {tr.n('ligues.matchJouer', toPlay, {
            scoring: tr.label(LEAGUE_SCORING_LABELS[l.scoring]),
            rule,
            pending: pending ? tr('ligues.confirmer2', { pending }) : '',
          })}
        </Text>
      </View>
      {tab === 'classement' ? (
        desktop ? (
          <View style={styles.columns}>
            <ScrollView style={styles.main}>{standings}</ScrollView>
            <ScrollView style={styles.sideCol}>{currentDay}</ScrollView>
          </View>
        ) : (
          <>
            {standings}
            {currentDay}
          </>
        )
      ) : (
        <ScrollView style={desktop ? styles.main : undefined}>
          {tab === 'calendrier' ? calendar : teamsTab}
        </ScrollView>
      )}
      <ConfirmDialog
        open={withdrawing !== null}
        title={tr('ligues.retirer', { withdrawing: withdrawing ? name(withdrawing) : '' })}
        message={tr('ligues.avantMoitieSesMatchs')}
        confirmLabel={tr('ligues.retirerEquipe')}
        onClose={() => setWithdrawing(null)}
        onConfirm={() => withdrawing && withdraw(withdrawing)}
      />
    </ToolPage>
  )
}

/** Un match du calendrier : un clic ouvre la saisie du score ; forfaits et report dans « ··· ». */
function MatchRow({
  m,
  name,
  state,
  open,
  onToggle,
  onScore,
  onForfeit,
  onPostpone,
  onError,
}: {
  m: Match
  name: (id: string) => string
  state: React.ReactNode
  open: boolean
  onToggle: () => void
  onScore: (sets: { a: number; b: number }[]) => void
  onForfeit: (team: string) => void
  onPostpone: (date: string) => void
  onError: (message: string) => void
}) {
  const [score, setScore] = useState(formatSets(m.sets ?? m.proposal?.sets))
  const [more, setMore] = useState(false)
  const [date, setDate] = useState(m.postponedTo ?? '')
  return (
    <View style={[styles.match, open && styles.matchOpen]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr('ligues.contre', {
          a: name(m.a),
          b: name(m.b),
          action: open ? 'fermer' : tr('ligues.saisirOuCorriger'),
        })}
        onPress={onToggle}
        style={({ hovered }) => [styles.matchLine, hovered && styles.hover]}
      >
        <Text style={[styles.teamsLine, styles.grow]}>
          {name(m.a)} — {name(m.b)}
        </Text>
        <Text style={[cell.data, styles.score]}>{formatSets(m.sets ?? m.proposal?.sets)}</Text>
        <View style={styles.stateCell}>{state}</View>
      </Pressable>
      {open ? (
        <View style={styles.editor}>
          <View style={styles.inline}>
            <View style={styles.scoreField}>
              <Field
                label={tr('ligues.score643')}
                value={score}
                onChangeText={setScore}
                autoFocus
              />
            </View>
            <Button
              label={tr('ja.valider')}
              onPress={() => {
                const sets = parseSets(score)
                if (sets) onScore(sets)
                else onError(tr('ligues.scoreIllisibleEcrisPar'))
              }}
            />
            <Button
              label={more ? tr('common.close') : '···'}
              variant="contour"
              onPress={() => setMore(!more)}
            />
          </View>
          {more ? (
            <View style={styles.more}>
              <Button
                label={tr('ligues.forfait2', { a: name(m.a) })}
                variant="alerte"
                onPress={() => onForfeit(m.a)}
              />
              <Button
                label={tr('ligues.forfait3', { b: name(m.b) })}
                variant="alerte"
                onPress={() => onForfeit(m.b)}
              />
              <View style={styles.inline}>
                <View style={styles.scoreField}>
                  <Field
                    label={tr('ligues.reporterAaaaMmJj')}
                    value={date}
                    onChangeText={setDate}
                  />
                </View>
                <Button
                  label={tr('ligues.reporter')}
                  variant="contour"
                  onPress={() => onPostpone(date)}
                />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  tabsPhone: { paddingHorizontal: 0 },
  columns: { flex: 1, flexDirection: 'row', minHeight: 0 },
  main: { flex: 1 },
  sideCol: { width: 400, flexGrow: 0, borderLeftWidth: rules.ligne, borderColor: colors.encre },
  side: { padding: 24, gap: 12 },
  sidePhone: { paddingHorizontal: 0 },
  h2: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.encre },
  matchCard: {
    gap: 8,
    padding: 12,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  teams: {
    fontFamily: fonts.display,
    fontSize: 19,
    lineHeight: 22,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  standRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 32,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  standHead: { minHeight: 36 },
  headText: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisTexte },
  grow: { flex: 1, minWidth: 0 },
  num: { width: 48 },
  rank: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  first: { color: colors.piste },
  week: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  truce: { backgroundColor: '#E8E4DC', flexDirection: 'row', alignItems: 'center', gap: 16 },
  weekHead: { flexDirection: 'row', alignItems: 'baseline', gap: 16 },
  weekTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  muted: { color: colors.grisTexte },
  match: { borderWidth: rules.ligne, borderColor: 'transparent' },
  matchOpen: { borderColor: colors.piste, borderWidth: 2, backgroundColor: colors.blanc },
  matchLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  hover: { backgroundColor: colors.blanc },
  teamsLine: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  score: { width: 120 },
  stateCell: { width: 180, alignItems: 'flex-start' },
  editor: { padding: 10, gap: 10 },
  scoreField: { width: 220 },
  more: { gap: 8, alignItems: 'flex-start' },
  explain: { paddingHorizontal: 32, paddingVertical: 14 },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
  },
  link: { fontFamily: fonts.mono, fontSize: 12, color: colors.pisteHover },
})
