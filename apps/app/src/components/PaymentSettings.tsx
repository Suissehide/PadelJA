import { Button, Choices, Field, Meta } from '@padelja/design-system'
import type { ClubPayments } from '@padelja/shared'
import { useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'

/** État du paiement en ligne en une phrase (carte « Paiement en ligne » et réglages). */
export function paymentsSummary(p: ClubPayments) {
  if (!p.available) return 'Paiement en ligne pas encore ouvert sur Padel JA.'
  if (p.chargesEnabled)
    return 'Compte Stripe actif : les inscriptions payantes se règlent en ligne et arrivent sur le compte du club.'
  if (p.connected) return 'Compte Stripe à compléter avant de recevoir des paiements.'
  return 'Connecte le compte Stripe du club pour encaisser les inscriptions en ligne.'
}

/** Réglages du paiement en ligne (PJA-56, PJA-57) : Stripe, frais de service, remboursements, litiges. */
export function PaymentSettings({
  clubId,
  payments,
  isAdmin,
  onChange,
  onError,
}: {
  clubId: string
  payments: ClubPayments
  isAdmin: boolean
  onChange: (p: ClubPayments) => void
  onError: (message: string) => void
}) {
  const [refundDays, setRefundDays] = useState(
    payments.refundDeadlineDays == null ? '' : String(payments.refundDeadlineDays),
  )
  const [retained, setRetained] = useState(
    payments.refundRetainedCents ? String(payments.refundRetainedCents / 100) : '',
  )
  const params = { path: { clubId } }

  return (
    <View style={styles.wrap}>
      <Meta>{paymentsSummary(payments)}</Meta>
      {isAdmin && payments.available ? (
        <>
          {!payments.chargesEnabled ? (
            <Button
              label={payments.connected ? 'Compléter le compte Stripe' : 'Connecter Stripe'}
              onPress={async () => {
                const res = await api.POST('/clubs/{clubId}/payments/onboarding', { params })
                if (res.data) Linking.openURL(res.data.url)
                else onError(errorMessage(res.error))
              }}
            />
          ) : null}
          <Meta>
            Frais de service Padel JA : {(payments.feeCents / 100).toFixed(2).replace('.', ',')} €
            par paire
          </Meta>
          <Choices
            options={[
              { value: 'player', label: 'Payés par le joueur' },
              { value: 'club', label: 'Absorbés par le club' },
            ]}
            value={payments.feePaidByPlayer ? 'player' : 'club'}
            onChange={async (v) => {
              const res = await api.PUT('/clubs/{clubId}/payments/policy', {
                params,
                body: { feePaidByPlayer: v === 'player' },
              })
              if (res.data) onChange(res.data)
              else onError(errorMessage(res.error))
            }}
          />
          <View style={styles.inline}>
            <Field
              label="Remboursé jusqu’à J- (vide = non)"
              value={refundDays}
              onChangeText={setRefundDays}
              keyboardType="number-pad"
            />
            <Field
              label="Retenue (€)"
              value={retained}
              onChangeText={setRetained}
              keyboardType="decimal-pad"
            />
            <Button
              label="Enregistrer"
              variant="contour"
              onPress={async () => {
                const res = await api.PUT('/clubs/{clubId}/payments/policy', {
                  params,
                  body: {
                    refundDeadlineDays: refundDays.trim() ? Number(refundDays) : null,
                    refundRetainedCents: Math.round(Number(retained.replace(',', '.') || 0) * 100),
                  },
                })
                if (res.data) onChange(res.data)
                else onError(errorMessage(res.error))
              }}
            />
          </View>
        </>
      ) : null}
      {payments.disputes.map((d) => (
        <Meta key={d.paymentId}>
          ▲ Litige ouvert · {d.tournament} · {(d.amountCents / 100).toFixed(2)} € · à traiter dans
          le tableau de bord Stripe
        </Meta>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' },
})
