import { Button, Choices, colors, Field, fonts, TextLink, useToast } from '@padelja/design-system'
import { type EventRate, RATE_KIND_LABELS, RATE_KINDS } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

type Row = { id?: string; label: string; kind: EventRate['kind']; price: string }
const KIND_OPTIONS = RATE_KINDS.map((k) => ({
  value: k,
  label: { MEMBER: 'Membres', YOUTH: '-18 ans', OTHER: 'Au choix' }[k],
}))
const plain = (c: number) => (c / 100).toFixed(2).replace('.', ',')
const cents = (v: string) => Math.round(Number(v.replace(',', '.').replace(/\s|€/g, '')) * 100)

/**
 * Tarifs par joueur d'une épreuve : le plein tarif est le prix de l'épreuve ; les tarifs réduits
 * « membres » et « -18 ans » s'appliquent d'office, « au choix » seulement quand le JA le donne.
 */
export function EventRates({
  tournamentId,
  eventId,
  basePriceCents,
  onSaved,
}: {
  tournamentId: string
  eventId: string
  basePriceCents: number
  onSaved?: () => void
}) {
  const toast = useToast()
  const [rows, setRows] = useState<Row[] | null>(null)
  const path = { tournamentId, eventId }

  useEffect(() => {
    api
      .GET('/tournaments/{tournamentId}/events/{eventId}/rates', {
        params: { path: { tournamentId, eventId } },
      })
      .then(({ data }) =>
        setRows(
          (data ?? []).map((r) => ({
            id: r.id,
            label: r.label,
            kind: r.kind,
            price: plain(r.priceCents),
          })),
        ),
      )
  }, [tournamentId, eventId])

  if (!rows) return null
  const set = (i: number, patch: Partial<Row>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  async function save() {
    if (!rows) return
    const bad = rows.find((r) => !r.label.trim() || !(cents(r.price) >= 0))
    if (bad) return toast.error('Chaque tarif a un nom et un prix')
    const { data, error } = await api.PUT('/tournaments/{tournamentId}/events/{eventId}/rates', {
      params: { path },
      body: {
        rates: rows.map((r) => ({
          id: r.id,
          label: r.label.trim(),
          kind: r.kind,
          priceCents: cents(r.price),
        })),
      },
    })
    if (error) return toast.error(errorMessage(error))
    setRows(
      data.map((r) => ({ id: r.id, label: r.label, kind: r.kind, price: plain(r.priceCents) })),
    )
    toast.success('Tarifs enregistrés, les parts pas encore réglées sont recalculées')
    onSaved?.()
  }

  return (
    <View style={styles.box}>
      <Text style={styles.hint}>
        Plein tarif : {basePriceCents ? `${plain(basePriceCents)} € par joueur` : 'gratuit'}. Chaque
        joueur paie sa part ; un tarif réduit « Membres » (club de la licence) ou « -18 ans »
        s’applique d’office, un tarif « Au choix » quand vous le donnez depuis la fiche du joueur.
      </Text>
      {rows.map((r, i) => (
        <View key={r.id ?? `new-${i}`} style={styles.rate}>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field label="Nom" value={r.label} onChangeText={(label) => set(i, { label })} />
            </View>
            <View style={styles.price}>
              <Field
                label="Prix (€)"
                value={r.price}
                onChangeText={(price) => set(i, { price })}
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          <Choices
            size="petit"
            options={KIND_OPTIONS}
            value={r.kind}
            onChange={(kind) => set(i, { kind })}
          />
          <View style={styles.inline}>
            <Text style={[styles.hint, styles.grow]}>{RATE_KIND_LABELS[r.kind]}</Text>
            <TextLink
              label="Retirer"
              tone="alerte"
              onPress={() => setRows(rows.filter((_, j) => j !== i))}
            />
          </View>
        </View>
      ))}
      <View style={styles.inline}>
        <TextLink
          label="+ Ajouter un tarif"
          onPress={() =>
            setRows([
              ...rows,
              {
                label: rows.some((r) => r.kind === 'MEMBER') ? '' : 'Membre du club',
                kind: rows.some((r) => r.kind === 'MEMBER') ? 'OTHER' : 'MEMBER',
                price: '',
              },
            ])
          }
        />
        <View style={styles.grow} />
        <Button label="Enregistrer les tarifs" variant="contour" onPress={save} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  rate: { gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.grisFond },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  price: { width: 120 },
  hint: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, color: colors.grisTexte },
})
