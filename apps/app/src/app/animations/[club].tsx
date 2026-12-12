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

type Format = Animation['format']
type Item = Pick<
  Animation,
  'id' | 'code' | 'name' | 'date' | 'format' | 'finished' | 'teams' | 'courts'
> & {
  size: number
}

/** Une ligne par format, pour choisir sans connaître les noms. */
const FORMAT_HELP: Record<Format, string> = {
  AMERICANO: 'Partenaire différent à chaque round, classement individuel.',
  MEXICANO: 'Les paires se font selon le classement après chaque round.',
  MIX: 'Quelques rounds d’americano, puis du mexicano.',
  MONTANTE: 'Les gagnants montent d’une piste, les perdants descendent.',
}
const SHORT: Record<Format, string> = {
  AMERICANO: 'Americano',
  MEXICANO: 'Mexicano',
  MIX: 'Mix',
  MONTANTE: 'Montante',
}
const today = () => new Date().toISOString().slice(0, 10)
const longDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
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
      back={{ label: 'Club', onPress: () => router.push('/club') }}
      kicker="Hors homologation, sans MOJA"
      title="Animations"
      actions={<Button label="+ Nouvelle animation" variant="bleu" onPress={() => setOpen(true)} />}
    >
      <ToolTable
        columns={[
          { label: 'Date', width: 130 },
          { label: 'Animation' },
          { label: 'Format', width: 140 },
          { label: 'Participants', width: 220 },
          { label: 'État', width: 140 },
        ]}
        empty={
          list
            ? 'Aucune animation pour l’instant : lance la première avec « Nouvelle animation ».'
            : undefined
        }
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
              {a.size} {a.teams ? 'équipes' : 'joueurs'} · {a.courts} piste{a.courts > 1 ? 's' : ''}
            </Text>,
            <View key="e" style={styles.start}>
              {a.finished ? (
                <Tag label="Terminée" tone="done" />
              ) : a.date === today() ? (
                <Tag label="Aujourd’hui" tone="live" />
              ) : a.date < today() ? (
                <Tag label="Pas terminée" tone="plain" />
              ) : (
                <Tag label="À venir" tone="called" />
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
  const [name, setName] = useState('Soirée americano')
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
  const unit = teams === 'teams' ? 'équipe' : 'joueur'
  const summary =
    lines.length < 2
      ? `Ajoute au moins 2 ${unit}s`
      : `${lines.length} ${unit}${lines.length > 1 ? 's' : ''} sur ${Number(courts) || 1} piste${Number(courts) > 1 ? 's' : ''} · ${Number(minutes) || 15} min par round`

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
      title="Nouvelle animation"
      onClose={onClose}
      width={760}
      footnote={summary}
      actions={
        <>
          <Button label="Annuler" variant="contour" onPress={onClose} />
          <Button label="Créer et lancer" arrow onPress={create} disabled={lines.length < 2} />
        </>
      }
    >
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field label="Nom" value={name} onChangeText={setName} />
        </View>
        <View style={styles.date}>
          <Field label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} />
        </View>
      </View>
      <FieldLabel>Format</FieldLabel>
      <View style={styles.formats} accessibilityRole="radiogroup">
        {ANIMATION_FORMATS.map((f) => {
          const on = f === format
          return (
            <Pressable
              key={f}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${ANIMATION_FORMAT_LABELS[f]} : ${FORMAT_HELP[f]}`}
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
            { value: 'solo', label: 'Joueurs' },
            { value: 'teams', label: 'Équipes fixes' },
          ]}
          value={teams}
          onChange={setTeams}
        />
        <View style={styles.small}>
          <Field label="Pistes" value={courts} keyboardType="number-pad" onChangeText={setCourts} />
        </View>
        <View style={styles.small}>
          <Field
            label="Minutes par round"
            value={minutes}
            keyboardType="number-pad"
            onChangeText={setMinutes}
          />
        </View>
      </View>
      <Field
        label={
          teams === 'teams'
            ? `Équipes, une par ligne (${lines.length})`
            : `Joueurs, un par ligne (${lines.length})`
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
