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
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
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
      back={{ label: 'Club', onPress: () => router.push('/club') }}
      kicker={`Une journée par semaine, sans MOJA${running ? ` · ${running} en cours` : ''}`}
      title="Ligues"
      actions={<Button label="+ Nouvelle ligue" variant="bleu" onPress={() => setOpen(true)} />}
    >
      <ToolTable
        columns={[
          { label: 'Ligue' },
          { label: 'Niveau', width: 90 },
          { label: 'Journée', width: 100 },
          { label: 'Équipes', width: 90 },
          { label: 'Prochaine', width: 130 },
          { label: 'État', width: 250 },
        ]}
        empty={
          list
            ? 'Aucune ligue pour l’instant : crée la première avec « Nouvelle ligue ».'
            : undefined
        }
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
              {l.teams} équipes
            </Text>,
            <Text key="d" style={cell.data}>
              {l.nextDate ? `${weekday(l.nextDate)} ${dayMonth(l.nextDate)}` : '—'}
            </Text>,
            <View key="s" style={styles.start}>
              {l.closed ? (
                <Tag label={l.leader ? `Terminée · ${l.leader}` : 'Terminée'} tone="done" />
              ) : l.currentWeek === 0 ? (
                <Tag label={`Débute le ${dayMonth(l.startsOn)}`} tone="plain" />
              ) : (
                <Tag label="En cours" tone="live" />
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
  const [name, setName] = useState('Ligue du jeudi')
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
      ? 'Ajoute au moins 2 équipes'
      : `${count} journée${count > 1 ? 's' : ''}${end ? ` · du ${dayMonth(startsOn)} au ${dayMonth(end)}` : ''}${breaks.length ? ` (${breaks.length} trêve${breaks.length > 1 ? 's' : ''})` : ''}`

  function addBreak() {
    if (!ISO_DAY.test(breakDay)) return setError('Trêve : date au format AAAA-MM-JJ')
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
      title="Nouvelle ligue"
      onClose={onClose}
      width={760}
      footnote={summary}
      actions={
        <>
          <Button label="Annuler" variant="contour" onPress={onClose} />
          <Button
            label="Créer la ligue"
            arrow
            onPress={create}
            disabled={lines.length < 2 || !name.trim()}
          />
        </>
      }
    >
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field label="Nom" value={name} onChangeText={setName} />
        </View>
        <View style={styles.narrow}>
          <Field
            label="Niveau"
            value={level}
            onChangeText={setLevel}
            placeholder="P250, débutants…"
          />
        </View>
      </View>
      <FieldLabel>Calendrier</FieldLabel>
      <Choices
        options={[
          { value: '1', label: 'Aller simple' },
          { value: '2', label: 'Aller-retour' },
          { value: '0', label: 'Nombre de semaines' },
        ]}
        value={rounds}
        onChange={setRounds}
      />
      <View style={styles.inline}>
        <View style={styles.narrow}>
          <Field label="1re journée (AAAA-MM-JJ)" value={startsOn} onChangeText={setStartsOn} />
        </View>
        {rounds === '0' ? (
          <View style={styles.small}>
            <Field
              label="Semaines"
              value={weeks}
              keyboardType="number-pad"
              onChangeText={setWeeks}
            />
          </View>
        ) : null}
      </View>
      <FieldLabel>Trêves</FieldLabel>
      {breaks.length ? (
        <View style={styles.chips}>
          {breaks.map((b) => (
            <Pressable
              key={b}
              accessibilityRole="button"
              accessibilityLabel={`Retirer la trêve du ${dayMonth(b)}`}
              onPress={() => setBreaks(breaks.filter((x) => x !== b))}
              style={styles.chip}
            >
              <Text style={styles.chipText}>{dayMonth(b)}</Text>
              <Icon icon={X} size={13} strokeWidth={2.5} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Meta>Aucune trêve : les journées s’enchaînent chaque semaine.</Meta>
      )}
      <View style={styles.inline}>
        <View style={styles.breakField}>
          <Field
            label="Ajouter une trêve (AAAA-MM-JJ)"
            value={breakDay}
            onChangeText={setBreakDay}
            onSubmitEditing={addBreak}
            placeholder="2026-12-24"
          />
        </View>
        <Button label="Ajouter" variant="contour" onPress={addBreak} />
      </View>
      <FieldLabel>Barème</FieldLabel>
      <Choices
        options={LEAGUE_SCORINGS.map((k) => ({ value: k, label: LEAGUE_SCORING_LABELS[k] }))}
        value={scoring}
        onChange={setScoring}
      />
      <FieldLabel>Fin de saison</FieldLabel>
      <View style={styles.inline}>
        <Choices
          options={[
            { value: 'MANUAL', label: 'À la main' },
            { value: 'POINTS', label: 'À N points' },
            { value: 'MATCHES', label: 'Après N matchs' },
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
        label={`Équipes, une par ligne · e-mail facultatif (${lines.length})`}
        value={teams}
        onChangeText={setTeams}
        multiline
        placeholder={'Léa / Max ; lea@mail.fr\nInès / Tom'}
      />
      <Meta>Les équipes avec e-mail reçoivent leur lien de saisie et un rappel la veille.</Meta>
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
