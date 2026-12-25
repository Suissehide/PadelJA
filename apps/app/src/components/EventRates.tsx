import { Button, Choices, colors, Field, fonts, TextLink, useToast } from '@padelja/design-system'
import { type EventRate, RATE_KIND_LABELS, RATE_KINDS } from '@padelja/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { tr } from '@/lib/i18n'

type Row = { id?: string; label: string; kind: EventRate['kind']; price: string }
const kindOptions = () =>
  RATE_KINDS.map((k) => ({
    value: k,
    label: {
      MEMBER: tr('eventRates.membres'),
      YOUTH: tr('eventRates.moins18'),
      OTHER: tr('eventRates.choix'),
    }[k],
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
    if (bad) return toast.error(tr('eventRates.chaqueTarifNomPrix'))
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
    toast.success(tr('eventRates.tarifsEnregistresPartsPas'))
    onSaved?.()
  }

  return (
    <View style={styles.box}>
      <Text style={styles.hint}>
        {tr('eventRates.pleinTarifChaqueJoueur', {
          price: basePriceCents
            ? tr('eventRates.parJoueur', { basePriceCents: plain(basePriceCents) })
            : 'gratuit',
        })}
      </Text>
      {rows.map((r, i) => (
        <View key={r.id ?? `new-${i}`} style={styles.rate}>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label={tr('player.lastName')}
                value={r.label}
                onChangeText={(label) => set(i, { label })}
              />
            </View>
            <View style={styles.price}>
              <Field
                label={tr('eventRates.prix')}
                value={r.price}
                onChangeText={(price) => set(i, { price })}
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          <Choices
            size="petit"
            options={kindOptions()}
            value={r.kind}
            onChange={(kind) => set(i, { kind })}
          />
          <View style={styles.inline}>
            <Text style={[styles.hint, styles.grow]}>{tr.label(RATE_KIND_LABELS[r.kind])}</Text>
            <TextLink
              label={tr('ja.retirer')}
              tone="alerte"
              onPress={() => setRows(rows.filter((_, j) => j !== i))}
            />
          </View>
        </View>
      ))}
      <View style={styles.inline}>
        <TextLink
          label={tr('eventRates.ajouterTarif')}
          onPress={() =>
            setRows([
              ...rows,
              {
                label: rows.some((r) => r.kind === 'MEMBER') ? '' : tr('eventRates.membreClub'),
                kind: rows.some((r) => r.kind === 'MEMBER') ? 'OTHER' : 'MEMBER',
                price: '',
              },
            ])
          }
        />
        <View style={styles.grow} />
        <Button label={tr('eventRates.enregistrerTarifs')} variant="contour" onPress={save} />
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
