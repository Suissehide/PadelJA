import {
  Button,
  Choices,
  colors,
  Dialog,
  Field,
  FieldLabel,
  fonts,
  rules,
  useToastError,
} from '@padelja/design-system'
import { ANIMATION_FORMAT_LABELS, ANIMATION_FORMATS, type Animation } from '@padelja/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage, ToolTable } from '@/components/ToolPage'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

type Format = Animation['format']
type Item = Pick<
  Animation,
  'id' | 'code' | 'name' | 'date' | 'format' | 'finished' | 'teams' | 'courts'
> & {
  size: number
}

/** Une ligne par format, pour choisir sans connaître les noms. */
const FORMAT_HELP: Record<Format, string> = {
  get AMERICANO() {
    return tr('animations.partenaireDifferentChaqueRound')
  },
  get MEXICANO() {
    return tr('animations.pairesSeFontSelon')
  },
  get MIX() {
    return tr('animations.quelquesRoundsAmericanoPuis')
  },
  get MONTANTE() {
    return tr('animations.gagnantsMontentPistePerdants')
  },
}
const SHORT: Record<Format, string> = {
  get AMERICANO() {
    return tr('animations.americano')
  },
  get MEXICANO() {
    return tr('animations.mexicano')
  },
  get MIX() {
    return tr('animations.mix')
  },
  get MONTANTE() {
    return tr('animations.montante')
  },
}
const today = () => new Date().toISOString().slice(0, 10)
const longDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(localeTag(), {
    weekday: 'short',
    day: 'numeric',
    month: '2-digit',
  })

/** Animations du club (PJA-74) : soirées americano, mexicano, mix, montante-descendante, hors homologation. */
export default function AnimationsScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<Item[] | null>(null)
  const [open, setOpen] = useState(false)
  const [, setError] = useToastError()

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/animations', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  const openAnimation = (id: string) =>
    router.push({ pathname: '/animation/[id]', params: { id, club } })

  return (
    <ToolPage
      back={{ label: tr('profile.club'), onPress: () => router.push('/club') }}
      kicker={tr('animations.horsHomologationSansMoja')}
      title={tr('ja.animations')}
      actions={
        <Button
          label={tr('animations.nouvelleAnimation')}
          variant="bleu"
          onPress={() => setOpen(true)}
        />
      }
    >
      <ToolTable
        columns={[
          { label: tr('ja.date'), width: 130 },
          { label: tr('animations.animation') },
          { label: tr('ja.format'), width: 140 },
          { label: tr('animations.participants'), width: 220 },
          { label: tr('ja.etat'), width: 140 },
        ]}
        empty={list ? tr('animations.aucuneAnimationPourInstant') : undefined}
        rows={(list ?? []).map((a) => ({
          key: a.id,
          onPress: () => openAnimation(a.id),
          cells: [
            <Text key="d" style={cell.data}>
              {longDay(a.date)}
            </Text>,
            <Text key="n" style={cell.name}>
              {a.name}
            </Text>,
            <View key="f" style={styles.start}>
              <Tag label={SHORT[a.format]} tone="plain" />
            </View>,
            <Text key="p" style={cell.data}>
              {tr.n('animations.piste', a.courts, {
                joueurs: a.teams ? tr('animations.equipes') : tr('ja.joueursMin'),
                total: a.size,
              })}
            </Text>,
            <View key="e" style={styles.start}>
              {a.finished ? (
                <Tag label={tr('ja.terminee')} tone="done" />
              ) : a.date === today() ? (
                <Tag label={tr('public.today')} tone="live" />
              ) : a.date < today() ? (
                <Tag label={tr('animations.pasTerminee')} tone="plain" />
              ) : (
                <Tag label={tr('mine.upcoming')} tone="called" />
              )}
            </View>,
          ],
        }))}
      />
      {open ? (
        <NewAnimation
          club={club}
          onClose={() => setOpen(false)}
          onCreated={(id) => {
            setOpen(false)
            openAnimation(id)
          }}
        />
      ) : null}
    </ToolPage>
  )
}

function NewAnimation({
  club,
  onClose,
  onCreated,
}: {
  club: string
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState(tr('animations.soireeAmericano'))
  const [date, setDate] = useState(today())
  const [format, setFormat] = useState<Format>('AMERICANO')
  const [teams, setTeams] = useState<'solo' | 'teams'>('solo')
  const [courts, setCourts] = useState('4')
  const [minutes, setMinutes] = useState('15')
  const [names, setNames] = useState('')
  const [, setError] = useToastError()

  const lines = names
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const summary =
    lines.length < 2
      ? teams === 'teams'
        ? tr('ja.ajouteMoins2Equipes')
        : tr('animations.ajouteMoins2Joueurs')
      : tr('animations.minParRound', {
          text:
            teams === 'teams'
              ? tr.n('animations.equipe', lines.length)
              : tr.n('animations.joueur', lines.length),
          text2: tr.n('animations.piste2', Number(courts) || 1, { courts: Number(courts) || 1 }),
          minutes: Number(minutes) || 15,
        })

  async function create() {
    const res = await api.POST('/clubs/{clubId}/animations', {
      params: { path: { clubId: club } },
      body: {
        name,
        date,
        format,
        teams: teams === 'teams',
        courts: Number(courts) || 1,
        mixRounds: 3,
        roundMinutes: Number(minutes) || 15,
        names: lines,
      },
    })
    if (res.data) onCreated(res.data.id)
    else setError(errorMessage(res.error))
  }

  return (
    <Dialog
      open
      title={tr('animations.nouvelleAnimation2')}
      onClose={onClose}
      width={760}
      footnote={summary}
      actions={
        <>
          <Button label={tr('common.cancel')} variant="contour" onPress={onClose} />
          <Button
            label={tr('animations.creerLancer')}
            arrow
            onPress={create}
            disabled={lines.length < 2}
          />
        </>
      }
    >
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field label={tr('player.lastName')} value={name} onChangeText={setName} />
        </View>
        <View style={styles.date}>
          <Field label={tr('animations.dateAaaaMmJj')} value={date} onChangeText={setDate} />
        </View>
      </View>
      <FieldLabel>{tr('ja.format')}</FieldLabel>
      <View style={styles.formats} accessibilityRole="radiogroup">
        {ANIMATION_FORMATS.map((f) => {
          const on = f === format
          return (
            <Pressable
              key={f}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${tr.label(ANIMATION_FORMAT_LABELS[f])} : ${FORMAT_HELP[f]}`}
              onPress={() => setFormat(f)}
              style={[styles.format, on && styles.formatOn]}
            >
              <Text style={[styles.formatName, on && styles.onDark]}>{SHORT[f]}</Text>
              <Text style={[styles.formatHelp, on && styles.onDark]}>{FORMAT_HELP[f]}</Text>
            </Pressable>
          )
        })}
      </View>
      <View style={styles.inline}>
        <Choices
          options={[
            { value: 'solo', label: tr('ja.joueurs') },
            { value: 'teams', label: tr('animations.equipesFixes') },
          ]}
          value={teams}
          onChange={setTeams}
        />
        <View style={styles.small}>
          <Field
            label={tr('ja.pistes')}
            value={courts}
            keyboardType="number-pad"
            onChangeText={setCourts}
          />
        </View>
        <View style={styles.small}>
          <Field
            label={tr('animations.minutesParRound')}
            value={minutes}
            keyboardType="number-pad"
            onChangeText={setMinutes}
          />
        </View>
      </View>
      <Field
        label={
          teams === 'teams'
            ? tr('animations.equipesParLigne', { n: lines.length })
            : tr('animations.joueursParLigne', { n: lines.length })
        }
        value={names}
        onChangeText={setNames}
        multiline
        style={styles.area}
        placeholder={teams === 'teams' ? 'Léa / Max\nInès / Tom' : 'Léa Martin\nMax Durand'}
      />
    </Dialog>
  )
}

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1, minWidth: 200 },
  date: { width: 200 },
  small: { width: 140 },
  area: { minHeight: 120, textAlignVertical: 'top' },
  formats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  format: {
    flexBasis: 150,
    flexGrow: 1,
    gap: 6,
    padding: 10,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  formatOn: { backgroundColor: colors.encre, borderWidth: 2 },
  formatName: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  formatHelp: { fontFamily: fonts.monoMedium, fontSize: 11, lineHeight: 15, color: colors.encre },
  onDark: { color: colors.blanc },
})
