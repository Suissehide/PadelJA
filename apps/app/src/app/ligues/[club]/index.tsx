import {
  Button,
  Choices,
  colors,
  Dialog,
  Field,
  FieldLabel,
  fonts,
  Icon,
  Meta,
  rules,
  useToastError,
  X,
} from '@padelja/design-system'
import { LEAGUE_SCORING_LABELS, LEAGUE_SCORINGS } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage, ToolTable } from '@/components/ToolPage'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

type League = {
  id: string
  name: string
  level: string
  startsOn: string
  weeks: number
  currentWeek: number
  teams: number
  nextDate: string | null
  closed: boolean
  leader: string | null
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const weekday = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), { weekday: 'short' }).replace('.', '')
const addDays = (iso: string, days: number) =>
  new Date(new Date(`${iso}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10)

/** Journées d'un championnat : tous contre tous (n − 1, ou n si impair), doublé en aller-retour. */
function journeys(teams: number, rounds: '0' | '1' | '2', weeks: number) {
  if (rounds === '0') return weeks
  const once = teams % 2 ? teams : teams - 1
  return Math.max(once, 1) * Number(rounds)
}

/** Ligues du club (PJA-75) : tableau des ligues, création dans une fenêtre. */
export default function LeaguesScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<League[] | null>(null)
  const [open, setOpen] = useState(false)
  const [, setError] = useToastError()

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/leagues', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  const running = list?.filter((l) => !l.closed).length ?? 0
  const openLeague = (id: string) =>
    router.push({ pathname: '/ligues/[club]/[id]', params: { club, id } })

  return (
    <ToolPage
      back={{ label: tr('profile.club'), onPress: () => router.push('/club') }}
      kicker={tr('ligues.journeeParSemaineSans', {
        state: running ? tr('ligues.cours', { running }) : '',
      })}
      title={tr('ja.ligues')}
      actions={
        <Button label={tr('ligues.nouvelleLigue')} variant="bleu" onPress={() => setOpen(true)} />
      }
    >
      <ToolTable
        columns={[
          { label: tr('ja.ligue') },
          { label: tr('ligues.niveau'), width: 90 },
          { label: tr('ligues.journee2'), width: 100 },
          { label: tr('ligues.equipes'), width: 90 },
          { label: tr('ligues.prochaine'), width: 130 },
          { label: tr('ja.etat'), width: 250 },
        ]}
        empty={list ? tr('ligues.aucuneLiguePourInstant') : undefined}
        rows={(list ?? []).map((l) => ({
          key: l.id,
          onPress: () => openLeague(l.id),
          cells: [
            <Text key="n" style={cell.name}>
              {l.name}
            </Text>,
            <Text key="l" style={cell.data}>
              {l.level || '—'}
            </Text>,
            <Text key="w" style={cell.data}>
              {l.currentWeek} / {l.weeks}
            </Text>,
            <Text key="t" style={cell.data}>
              {tr('ligues.equipes2', { teams: l.teams })}
            </Text>,
            <Text key="d" style={cell.data}>
              {l.nextDate ? `${weekday(l.nextDate)} ${dayMonth(l.nextDate)}` : '—'}
            </Text>,
            <View key="s" style={styles.start}>
              {l.closed ? (
                <Tag
                  label={l.leader ? tr('ligues.terminee', { leader: l.leader }) : tr('ja.terminee')}
                  tone="done"
                />
              ) : l.currentWeek === 0 ? (
                <Tag label={tr('ligues.debute', { startsOn: dayMonth(l.startsOn) })} tone="plain" />
              ) : (
                <Tag label={tr('ja.cours2')} tone="live" />
              )}
            </View>,
          ],
        }))}
      />
      {open ? (
        <NewLeague
          club={club}
          onClose={() => setOpen(false)}
          onCreated={(id) => {
            setOpen(false)
            openLeague(id)
          }}
        />
      ) : null}
    </ToolPage>
  )
}

/** Fenêtre « Nouvelle ligue » : calendrier, trêves en étiquettes, barème, fin de saison, équipes. */
function NewLeague({
  club,
  onClose,
  onCreated,
}: {
  club: string
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState(tr('ligues.ligueJeudi'))
  const [level, setLevel] = useState('')
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10))
  const [weeks, setWeeks] = useState('6')
  const [teams, setTeams] = useState('')
  const [rounds, setRounds] = useState<'0' | '1' | '2'>('2')
  const [breaks, setBreaks] = useState<string[]>([])
  const [breakDay, setBreakDay] = useState('')
  const [scoring, setScoring] = useState<(typeof LEAGUE_SCORINGS)[number]>('CLASSIC')
  const [endKind, setEndKind] = useState<'MANUAL' | 'POINTS' | 'MATCHES'>('MANUAL')
  const [endValue, setEndValue] = useState('')
  const [, setError] = useToastError()

  const lines = teams
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [n, e] = l.split(';').map((x) => x.trim())
      return { name: n ?? '', email: e || null }
    })
  const count = journeys(lines.length, rounds, Number(weeks) || 1)
  const end = ISO_DAY.test(startsOn) ? addDays(startsOn, (count + breaks.length - 1) * 7) : null
  const summary =
    lines.length < 2
      ? tr('ja.ajouteMoins2Equipes')
      : tr.n('ligues.journee3', count, {
          end: end ? tr('ligues.texte', { startsOn: dayMonth(startsOn), end: dayMonth(end) }) : '',
          text: breaks.length ? tr.n('ligues.treve2', breaks.length) : '',
        })

  function addBreak() {
    if (!ISO_DAY.test(breakDay)) return setError(tr('ligues.treveDateFormatAaaa'))
    if (!breaks.includes(breakDay)) setBreaks([...breaks, breakDay].sort())
    setBreakDay('')
  }

  async function create() {
    const res = await api.POST('/clubs/{clubId}/leagues', {
      params: { path: { clubId: club } },
      body: {
        name,
        level,
        startsOn,
        weeks: Number(weeks) || 1,
        teams: lines,
        ...(rounds !== '0' && { rounds: Number(rounds) as 1 | 2 }),
        breaks,
        scoring,
        endRule:
          endKind === 'MANUAL'
            ? { kind: 'MANUAL' }
            : { kind: endKind, value: Number(endValue) || 1 },
      },
    })
    if (res.data) onCreated(res.data.id)
    else setError(errorMessage(res.error))
  }

  return (
    <Dialog
      open
      title={tr('ligues.nouvelleLigue2')}
      onClose={onClose}
      width={760}
      footnote={summary}
      actions={
        <>
          <Button label={tr('common.cancel')} variant="contour" onPress={onClose} />
          <Button
            label={tr('ligues.creerLigue')}
            arrow
            onPress={create}
            disabled={lines.length < 2 || !name.trim()}
          />
        </>
      }
    >
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field label={tr('player.lastName')} value={name} onChangeText={setName} />
        </View>
        <View style={styles.narrow}>
          <Field
            label={tr('ligues.niveau')}
            value={level}
            onChangeText={setLevel}
            placeholder={tr('ligues.p250Debutants')}
          />
        </View>
      </View>
      <FieldLabel>{tr('public.before.calendar')}</FieldLabel>
      <Choices
        options={[
          { value: '1', label: tr('ligues.allerSimple') },
          { value: '2', label: tr('ligues.allerRetour') },
          { value: '0', label: tr('ligues.nombreSemaines') },
        ]}
        value={rounds}
        onChange={setRounds}
      />
      <View style={styles.inline}>
        <View style={styles.narrow}>
          <Field
            label={tr('ligues.1reJourneeAaaaMm')}
            value={startsOn}
            onChangeText={setStartsOn}
          />
        </View>
        {rounds === '0' ? (
          <View style={styles.small}>
            <Field
              label={tr('ligues.semaines')}
              value={weeks}
              keyboardType="number-pad"
              onChangeText={setWeeks}
            />
          </View>
        ) : null}
      </View>
      <FieldLabel>{tr('ligues.treves')}</FieldLabel>
      {breaks.length ? (
        <View style={styles.chips}>
          {breaks.map((b) => (
            <Pressable
              key={b}
              accessibilityRole="button"
              accessibilityLabel={tr('ligues.retirerTreve', { b: dayMonth(b) })}
              onPress={() => setBreaks(breaks.filter((x) => x !== b))}
              style={styles.chip}
            >
              <Text style={styles.chipText}>{dayMonth(b)}</Text>
              <Icon icon={X} size={13} strokeWidth={2.5} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Meta>{tr('ligues.aucuneTreveJourneesEnchainent')}</Meta>
      )}
      <View style={styles.inline}>
        <View style={styles.breakField}>
          <Field
            label={tr('ligues.ajouterTreveAaaaMm')}
            value={breakDay}
            onChangeText={setBreakDay}
            onSubmitEditing={addBreak}
            placeholder="2026-12-24"
          />
        </View>
        <Button label={tr('common.add')} variant="contour" onPress={addBreak} />
      </View>
      <FieldLabel>{tr('ligues.bareme')}</FieldLabel>
      <Choices
        options={LEAGUE_SCORINGS.map((k) => ({
          value: k,
          label: tr.label(LEAGUE_SCORING_LABELS[k]),
        }))}
        value={scoring}
        onChange={setScoring}
      />
      <FieldLabel>{tr('ligues.finSaison')}</FieldLabel>
      <View style={styles.inline}>
        <Choices
          options={[
            { value: 'MANUAL', label: tr('ligues.main') },
            { value: 'POINTS', label: tr('ligues.points') },
            { value: 'MATCHES', label: tr('ligues.apresMatchs') },
          ]}
          value={endKind}
          onChange={setEndKind}
        />
        {endKind !== 'MANUAL' ? (
          <View style={styles.small}>
            <Field
              label="N"
              value={endValue}
              keyboardType="number-pad"
              onChangeText={setEndValue}
            />
          </View>
        ) : null}
      </View>
      <Field
        label={tr('ligues.equipesParLigneE', { n: lines.length })}
        value={teams}
        onChangeText={setTeams}
        multiline
        placeholder={'Léa / Max ; lea@mail.fr\nInès / Tom'}
      />
      <Meta>{tr('ligues.equipesAvecEMail')}</Meta>
    </Dialog>
  )
}

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' },
  grow: { flex: 1, minWidth: 200 },
  narrow: { width: 220 },
  small: { width: 110 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  breakField: { width: 220 },
  chip: {
    height: 32,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  chipText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre },
})
