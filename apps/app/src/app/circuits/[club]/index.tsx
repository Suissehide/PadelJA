import { Button, Dialog, Field, Meta, useToastError } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage, ToolTable } from '@/components/ToolPage'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

export const parseScale = (v: string) =>
  v
    .split(/[\s,;]+/)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0)

type Item = { id: string; name: string; stages: number; played: number; qualifiers: number }

/** Circuits multi-clubs du club organisateur (PJA-98) : tableau des circuits, création en fenêtre. */
export default function CircuitsScreen() {
  const { club } = useLocalSearchParams<{ club: string }>()
  const [list, setList] = useState<Item[] | null>(null)
  const [open, setOpen] = useState(false)
  const [, setError] = useToastError()

  const load = useCallback(() => {
    api
      .GET('/clubs/{clubId}/circuits', { params: { path: { clubId: club } } })
      .then((res) => (res.data ? setList(res.data) : setError(errorMessage(res.error))))
  }, [club])
  useEffect(load, [load])

  const openCircuit = (id: string) =>
    router.push({ pathname: '/circuits/[club]/[id]', params: { club, id } })

  return (
    <ToolPage
      back={{ label: tr('profile.club'), onPress: () => router.push('/club') }}
      kicker={tr('circuits.etapesDansPlusieursClubs')}
      title={tr('ja.circuits')}
      actions={
        <Button
          label={tr('circuits.nouveauCircuit')}
          variant="bleu"
          onPress={() => setOpen(true)}
        />
      }
    >
      <ToolTable
        columns={[
          { label: tr('ja.circuit') },
          { label: tr('ja.etapes'), width: 200 },
          { label: tr('circuits.master'), width: 140 },
          { label: tr('ja.etat'), width: 180 },
        ]}
        empty={list ? tr('circuits.aucunCircuitPourInstant') : undefined}
        rows={(list ?? []).map((c) => ({
          key: c.id,
          onPress: () => openCircuit(c.id),
          cells: [
            <Text key="n" style={cell.name}>
              {c.name}
            </Text>,
            <Text key="s" style={cell.data}>
              {`${tr.n('circuits.etape', c.stages)} · ${tr.n('circuits.jouee2', c.played)}`}
            </Text>,
            <Text key="q" style={cell.data}>
              {tr('circuits.qualifies', { qualifiers: c.qualifiers })}
            </Text>,
            <View key="e" style={styles.start}>
              {!c.stages ? (
                <Tag label={tr('circuits.sansEtape')} tone="plain" />
              ) : c.played === c.stages ? (
                <Tag label={tr('ja.termine')} tone="done" />
              ) : (
                <Tag
                  label={tr('circuits.etapeSur', { played: c.played + 1, stages: c.stages })}
                  tone="live"
                />
              )}
            </View>,
          ],
        }))}
      />
      {open ? (
        <NewCircuit
          club={club}
          onClose={() => setOpen(false)}
          onCreated={(id) => {
            setOpen(false)
            openCircuit(id)
          }}
        />
      ) : null}
    </ToolPage>
  )
}

function NewCircuit({
  club,
  onClose,
  onCreated,
}: {
  club: string
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState(tr('circuits.circuitPrintemps'))
  const [scale, setScale] = useState('100, 70, 50, 50, 30, 30, 30, 30')
  const [participation, setParticipation] = useState('5')
  const [qualifiers, setQualifiers] = useState('8')
  const [, setError] = useToastError()

  async function create() {
    const res = await api.POST('/clubs/{clubId}/circuits', {
      params: { path: { clubId: club } },
      body: {
        name,
        scale: parseScale(scale),
        participation: Number(participation) || 0,
        qualifiers: Number(qualifiers) || 1,
      },
    })
    if (res.data) onCreated(res.data.id)
    else setError(errorMessage(res.error))
  }

  return (
    <Dialog
      open
      title={tr('circuits.nouveauCircuit2')}
      onClose={onClose}
      width={560}
      actions={
        <>
          <Button label={tr('common.cancel')} variant="contour" onPress={onClose} />
          <Button
            label={tr('circuits.creerCircuit')}
            arrow
            onPress={create}
            disabled={!name.trim()}
          />
        </>
      }
    >
      <Field label={tr('player.lastName')} value={name} onChangeText={setName} />
      <Field
        label={tr('circuits.pointsParPlace1re')}
        value={scale}
        onChangeText={setScale}
        hint={tr('circuits.delaChaqueJoueurPrend')}
      />
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label={tr('circuits.pointsParticipation')}
            value={participation}
            keyboardType="number-pad"
            onChangeText={setParticipation}
          />
        </View>
        <View style={styles.grow}>
          <Field
            label={tr('circuits.qualifiesPourMaster')}
            value={qualifiers}
            keyboardType="number-pad"
            onChangeText={setQualifiers}
          />
        </View>
      </View>
      <Meta>{tr('circuits.etapesAjoutentEnsuiteAvec')}</Meta>
    </Dialog>
  )
}

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
  inline: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
})
