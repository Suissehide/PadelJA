import { Button, Dialog, Field, Meta, useToastError } from '@padelja/design-system'
import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { cell, ToolPage, ToolTable } from '@/components/ToolPage'
import { api, errorMessage } from '@/lib/api'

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
      back={{ label: 'Club', onPress: () => router.push('/club') }}
      kicker="Étapes dans plusieurs clubs, classement commun"
      title="Circuits"
      actions={<Button label="+ Nouveau circuit" variant="bleu" onPress={() => setOpen(true)} />}
    >
      <ToolTable
        columns={[
          { label: 'Circuit' },
          { label: 'Étapes', width: 200 },
          { label: 'Master', width: 140 },
          { label: 'État', width: 180 },
        ]}
        empty={
          list
            ? 'Aucun circuit pour l’instant : crée le premier avec « Nouveau circuit ».'
            : undefined
        }
        rows={(list ?? []).map((c) => ({
          key: c.id,
          onPress: () => openCircuit(c.id),
          cells: [
            <Text key="n" style={cell.name}>
              {c.name}
            </Text>,
            <Text key="s" style={cell.data}>
              {c.stages} étape{c.stages > 1 ? 's' : ''} · {c.played} jouée{c.played > 1 ? 's' : ''}
            </Text>,
            <Text key="q" style={cell.data}>
              {c.qualifiers} qualifiés
            </Text>,
            <View key="e" style={styles.start}>
              {!c.stages ? (
                <Tag label="Sans étape" tone="plain" />
              ) : c.played === c.stages ? (
                <Tag label="Terminé" tone="done" />
              ) : (
                <Tag label={`Étape ${c.played + 1} sur ${c.stages}`} tone="live" />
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
  const [name, setName] = useState('Circuit du printemps')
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
      title="Nouveau circuit"
      onClose={onClose}
      width={560}
      actions={
        <>
          <Button label="Annuler" variant="contour" onPress={onClose} />
          <Button label="Créer le circuit" arrow onPress={create} disabled={!name.trim()} />
        </>
      }
    >
      <Field label="Nom" value={name} onChangeText={setName} />
      <Field
        label="Points par place (1re, 2e, 3e…)"
        value={scale}
        onChangeText={setScale}
        hint="Au-delà, chaque joueur prend les points de participation."
      />
      <View style={styles.inline}>
        <View style={styles.grow}>
          <Field
            label="Points de participation"
            value={participation}
            keyboardType="number-pad"
            onChangeText={setParticipation}
          />
        </View>
        <View style={styles.grow}>
          <Field
            label="Qualifiés pour le master"
            value={qualifiers}
            keyboardType="number-pad"
            onChangeText={setQualifiers}
          />
        </View>
      </View>
      <Meta>
        Les étapes s’ajoutent ensuite avec le code de chaque tournoi, même dans un autre club.
      </Meta>
    </Dialog>
  )
}

const styles = StyleSheet.create({
  start: { alignItems: 'flex-start' },
  inline: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1 },
})
