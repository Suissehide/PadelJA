import { Button, colors, fonts, rules, TextLink } from '@padelja/design-system'
import { Platform, StyleSheet, Text, View } from 'react-native'

type Share = {
  id: string
  player: string
  rateLabel: string | null
  priceCents: number
  remainingCents: number
  /** Lien de paiement de la part (page de gestion seulement), à envoyer au partenaire. */
  payUrl?: string
}

const euros = (c: number) =>
  (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

/**
 * Parts de la paire vues par un joueur : chacun règle la sienne (frais de service par joueur), ou
 * l'un paie pour les deux. La place est confirmée quand les deux parts sont réglées.
 */
export function SharesToPay({
  shares,
  feeCents,
  mine,
  payable,
  onPay,
  onCopy,
}: {
  shares: Share[]
  feeCents: number
  /** Part du joueur qui regarde (lien de paiement) ; absente sur la page de gestion. */
  mine?: string
  payable: boolean
  /** shareId : payer cette part ; null : payer toutes les parts qui restent. */
  onPay: (shareId: string | null) => void
  onCopy?: (url: string) => void
}) {
  const unpaid = shares.filter((s) => s.remainingCents > 0)
  const total = unpaid.reduce((n, s) => n + s.remainingCents + feeCents, 0)
  return (
    <View style={styles.box}>
      {shares.map((s) => (
        <View key={s.id} style={styles.row}>
          <View style={styles.grow}>
            <Text style={styles.name}>
              {s.player}
              {s.id === mine ? ' (toi)' : ''}
            </Text>
            <Text style={styles.meta}>
              {euros(s.priceCents)}
              {s.rateLabel ? ` · tarif ${s.rateLabel}` : ''}
              {s.remainingCents && feeCents ? ` + ${euros(feeCents)} de frais` : ''}
            </Text>
          </View>
          {s.remainingCents === 0 ? (
            <Text style={styles.paid}>RÉGLÉ</Text>
          ) : payable && (!mine || s.id === mine) ? (
            <TextLink
              label={`Payer ${euros(s.remainingCents + feeCents)}`}
              onPress={() => onPay(s.id)}
            />
          ) : (
            <Text style={styles.due}>À RÉGLER</Text>
          )}
          {s.payUrl && s.remainingCents && onCopy && Platform.OS === 'web' ? (
            <TextLink label="Copier son lien" onPress={() => onCopy(s.payUrl ?? '')} />
          ) : null}
        </View>
      ))}
      {payable && unpaid.length > 1 ? (
        <Button label={`Payer pour les deux · ${euros(total)}`} onPress={() => onPay(null)} />
      ) : payable && unpaid.length === 1 && mine && unpaid[0]?.id !== mine ? (
        <Button
          label={`Payer la part de ${unpaid[0]?.player} · ${euros(total)}`}
          variant="contour"
          onPress={() => onPay(null)}
        />
      ) : null}
      {!payable && unpaid.length ? (
        // « À RÉGLER » n'est pas un bouton : le club n'encaisse pas en ligne, ou la place
        // n'est pas (encore) tenue (liste d'attente, en attente de validation)
        <Text style={styles.meta}>Paiement en ligne indisponible pour cette inscription.</Text>
      ) : null}
      <Text style={styles.meta}>La place est confirmée quand les deux parts sont réglées.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: rules.ligne,
    borderColor: colors.grisFond,
  },
  grow: { flex: 1, gap: 2 },
  name: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  meta: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 19, color: colors.grisTexte },
  paid: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.piste },
  due: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.alerte },
})
