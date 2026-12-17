import {
  Button,
  colors,
  Dialog,
  Field,
  fonts,
  Meta,
  SectionTitle,
  Switch,
  TextLink,
  useToast,
} from '@padelja/design-system'
import { type ClubPayments, refundPolicyText } from '@padelja/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { api, errorMessage } from '@/lib/api'
import { openStripe } from '@/lib/payments'

/** État du paiement en ligne en une phrase (carte « Paiement en ligne » et réglages). */
export function paymentsSummary(p: ClubPayments) {
  if (!p.available) return 'Paiement en ligne pas encore ouvert sur Padel JA.'
  if (p.chargesEnabled)
    return 'Compte Stripe actif : les inscriptions payantes se règlent en ligne et arrivent sur le compte du club.'
  if (p.connected) return 'Compte Stripe à compléter avant de recevoir des paiements.'
  return 'Connecte le compte Stripe du club pour encaisser les inscriptions en ligne.'
}

/** Étiquette d'état du compte Stripe Connect, la même que sur la carte des outils. */
export function paymentsTag(p: ClubPayments): { label: string; tone: 'live' | 'late' | 'plain' } {
  if (!p.available) return { label: 'Pas encore ouvert', tone: 'plain' }
  if (p.chargesEnabled) return { label: 'Stripe actif', tone: 'live' }
  return { label: p.connected ? 'À compléter' : 'À connecter', tone: 'late' }
}

const euros = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`
const parseCents = (v: string) => Math.round(Number(v.replace(',', '.') || 0) * 100)

/**
 * Popup « Paiement en ligne » des outils du club (PJA-56, PJA-57) : compte Stripe Connect du club,
 * frais de service Padel JA (payés par le joueur ou absorbés), règle de remboursement affichée aux
 * joueurs et litiges Stripe. Les frais sont les mêmes quelle que soit la formule (page Abonnement).
 */
export function PaymentDialog({
  open,
  onClose,
  clubId,
  payments,
  isAdmin,
  onChange,
}: {
  open: boolean
  onClose: () => void
  clubId: string
  payments: ClubPayments
  isAdmin: boolean
  onChange: (p: ClubPayments) => void
}) {
  const toast = useToast()
  const [refundDays, setRefundDays] = useState('')
  const [retained, setRetained] = useState('')
  const [busy, setBusy] = useState(false)
  const params = { path: { clubId } }

  // Champs remis à l'état enregistré à chaque ouverture
  useEffect(() => {
    if (!open) return
    setRefundDays(payments.refundDeadlineDays == null ? '' : String(payments.refundDeadlineDays))
    setRetained(payments.refundRetainedCents ? String(payments.refundRetainedCents / 100) : '')
  }, [open, payments.refundDeadlineDays, payments.refundRetainedCents])

  const days = refundDays.trim() ? Number(refundDays) : null
  const retainedCents = parseCents(retained)
  const invalid =
    (days !== null && (!Number.isInteger(days) || days < 0 || days > 60)) ||
    Number.isNaN(retainedCents) ||
    retainedCents < 0 ||
    retainedCents > 10_000
  const dirty =
    days !== payments.refundDeadlineDays || retainedCents !== payments.refundRetainedCents
  const editable = isAdmin && payments.available

  const policy = async (body: {
    feePaidByPlayer?: boolean
    refundDeadlineDays?: number | null
    refundRetainedCents?: number
  }) => {
    setBusy(true)
    const res = await api.PUT('/clubs/{clubId}/payments/policy', { params, body })
    setBusy(false)
    if (!res.data) {
      toast.error(errorMessage(res.error))
      return false
    }
    onChange(res.data)
    return true
  }

  const connect = async () => {
    setBusy(true)
    const res = await api.POST('/clubs/{clubId}/payments/onboarding', { params })
    setBusy(false)
    if (res.data) openStripe(res.data.url)
    else toast.error(errorMessage(res.error))
  }

  const tag = paymentsTag(payments)

  return (
    <Dialog
      open={open}
      title="Paiement en ligne"
      onClose={onClose}
      width={760}
      footnote={
        !isAdmin
          ? 'Réglages réservés aux admins du club.'
          : 'Rembourser une paire : depuis sa fiche, dans le tournoi.'
      }
      actions={
        <>
          <Button label="Fermer" variant="contour" onPress={onClose} />
          {editable ? (
            <Button
              label="Enregistrer"
              disabled={!dirty || invalid || busy}
              onPress={async () => {
                if (await policy({ refundDeadlineDays: days, refundRetainedCents: retainedCents }))
                  toast.success('Règle de remboursement enregistrée')
              }}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.status}>
        <Tag {...tag} />
        <Text style={styles.via}>VIA STRIPE CONNECT</Text>
      </View>
      <Meta>{paymentsSummary(payments)}</Meta>
      {editable && !payments.chargesEnabled ? (
        <View style={styles.start}>
          <Button
            label={payments.connected ? 'Compléter le compte Stripe' : 'Connecter Stripe'}
            arrow
            disabled={busy}
            onPress={connect}
          />
          <Meta>Compte Stripe au nom du club : l’argent des inscriptions arrive chez lui.</Meta>
        </View>
      ) : null}
      {payments.chargesEnabled ? (
        <TextLink
          label="Virements et opérations : tableau de bord Stripe"
          tone="piste"
          onPress={() => Linking.openURL('https://dashboard.stripe.com')}
        />
      ) : null}

      {payments.available ? (
        <>
          <SectionTitle>FRAIS DE SERVICE</SectionTitle>
          <Text style={styles.big}>{euros(payments.feeCents)} PAR JOUEUR INSCRIT EN LIGNE</Text>
          <Switch
            value={payments.feePaidByPlayer}
            onChange={(v) => {
              policy({ feePaidByPlayer: v }).then(
                (ok) =>
                  ok &&
                  toast.success(v ? 'Frais payés par les joueurs' : 'Frais absorbés par le club'),
              )
            }}
            disabled={!editable || busy}
            label="Les joueurs paient les frais"
            detail={
              payments.feePaidByPlayer
                ? `Ajoutés à la part de chaque joueur (${euros(payments.feeCents)} par joueur).`
                : 'Le club les absorbe : ils sont retenus sur le paiement reçu.'
            }
          />
          <Meta>
            Chaque joueur paie sa part : une paire, c’est en général deux paiements. Stripe facture
            en plus une part fixe par paiement (en plus de son pourcentage), prélevée sur le compte
            du club : c’est au club de décider s’il la répercute sur le prix.
          </Meta>
          <View style={styles.inline}>
            <Meta>Les mêmes frais en Découverte et en Club Pro.</Meta>
            <TextLink
              label="Voir l’abonnement →"
              tone="piste"
              onPress={() => {
                onClose()
                router.push('/abonnement')
              }}
            />
          </View>

          <SectionTitle>REMBOURSEMENTS</SectionTitle>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label="Remboursé jusqu’à J- (vide = non)"
                value={refundDays}
                onChangeText={setRefundDays}
                keyboardType="number-pad"
                editable={editable}
                hint="Jours avant le tournoi, 60 au plus."
              />
            </View>
            <View style={styles.grow}>
              <Field
                label="Retenue par paire (€)"
                value={retained}
                onChangeText={setRetained}
                keyboardType="decimal-pad"
                editable={editable}
                hint="Gardée par le club, 100 € au plus."
              />
            </View>
          </View>
          <View style={styles.preview}>
            <Text style={styles.previewKicker}>AFFICHÉ AUX JOUEURS</Text>
            <Text style={styles.previewText}>
              {invalid
                ? 'Valeurs invalides.'
                : refundPolicyText(days, Number.isNaN(retainedCents) ? 0 : retainedCents)}
            </Text>
            <Meta>Remboursé sur la carte d’origine sous 5 à 10 jours.</Meta>
          </View>

          <View style={styles.disputesHead}>
            <SectionTitle style={styles.grow}>LITIGES STRIPE</SectionTitle>
            <Text style={[styles.count, payments.disputes.length > 0 && styles.alert]}>
              {payments.disputes.length} EN COURS
            </Text>
          </View>
          {payments.disputes.map((d) => (
            <View key={d.paymentId} style={styles.dispute}>
              <Text style={styles.disputeName}>{d.tournament}</Text>
              <Text style={styles.disputeAmount}>{euros(d.amountCents)}</Text>
            </View>
          ))}
          {payments.disputes.length ? (
            <Meta>À traiter dans le tableau de bord Stripe, avec les preuves d’inscription.</Meta>
          ) : null}
        </>
      ) : null}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  via: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte },
  start: { gap: 8, alignItems: 'flex-start' },
  big: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.encre },
  inline: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 200 },
  preview: {
    gap: 6,
    padding: 14,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  previewKicker: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisTexte },
  previewText: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 19, color: colors.encre },
  disputesHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  count: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  alert: { color: colors.alerte },
  dispute: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderBottomWidth: 1.5,
    borderColor: colors.encre,
  },
  disputeName: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  disputeAmount: { fontFamily: fonts.display, fontSize: 20, color: colors.encre },
})
