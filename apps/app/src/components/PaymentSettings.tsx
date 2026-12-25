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
import { tr } from '@/lib/i18n'
import { openStripe } from '@/lib/payments'

/** État du paiement en ligne en une phrase (carte « Paiement en ligne » et réglages). */
export function paymentsSummary(p: ClubPayments) {
  if (!p.available) return tr('paymentSettings.paiementLignePasEncore')
  if (p.chargesEnabled) return tr('paymentSettings.compteStripeActifInscriptions')
  if (p.connected) return tr('paymentSettings.compteStripeCompleterAvant')
  return tr('paymentSettings.connecteCompteStripeClub')
}

/** Étiquette d'état du compte Stripe Connect, la même que sur la carte des outils. */
export function paymentsTag(p: ClubPayments): { label: string; tone: 'live' | 'late' | 'plain' } {
  if (!p.available) return { label: tr('paymentSettings.pasEncoreOuvert'), tone: 'plain' }
  if (p.chargesEnabled) return { label: tr('paymentSettings.stripeActif'), tone: 'live' }
  return {
    label: p.connected ? tr('paymentSettings.completer') : tr('paymentSettings.connecter'),
    tone: 'late',
  }
}

const euros = (cents: number) => tr.money(cents, { cents: true })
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
      title={tr('ja.paiementLigne')}
      onClose={onClose}
      width={760}
      footnote={
        !isAdmin
          ? tr('paymentSettings.reglagesReservesAdminsClub')
          : tr('paymentSettings.rembourserPaireDepuisSa')
      }
      actions={
        <>
          <Button label={tr('common.close')} variant="contour" onPress={onClose} />
          {editable ? (
            <Button
              label={tr('common.save')}
              disabled={!dirty || invalid || busy}
              onPress={async () => {
                if (await policy({ refundDeadlineDays: days, refundRetainedCents: retainedCents }))
                  toast.success(tr('paymentSettings.regleRemboursementEnregistree'))
              }}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.status}>
        <Tag {...tag} />
        <Text style={styles.via}>{tr('paymentSettings.viaStripeConnect')}</Text>
      </View>
      <Meta>{paymentsSummary(payments)}</Meta>
      {editable && !payments.chargesEnabled ? (
        <View style={styles.start}>
          <Button
            label={
              payments.connected
                ? tr('paymentSettings.completerCompteStripe')
                : tr('ja.connecterStripe')
            }
            arrow
            disabled={busy}
            onPress={connect}
          />
          <Meta>{tr('paymentSettings.compteStripeNomClub')}</Meta>
        </View>
      ) : null}
      {payments.chargesEnabled ? (
        <TextLink
          label={tr('paymentSettings.virementsOperationsTableauBord')}
          tone="piste"
          onPress={() => Linking.openURL('https://dashboard.stripe.com')}
        />
      ) : null}

      {payments.available ? (
        <>
          <SectionTitle>{tr('paymentSettings.fraisService')}</SectionTitle>
          <Text style={styles.big}>
            {tr('paymentSettings.parJoueurInscritLigne', { feeCents: euros(payments.feeCents) })}
          </Text>
          <Switch
            value={payments.feePaidByPlayer}
            onChange={(v) => {
              policy({ feePaidByPlayer: v }).then(
                (ok) =>
                  ok &&
                  toast.success(
                    v
                      ? tr('paymentSettings.fraisPayesParJoueurs')
                      : tr('paymentSettings.fraisAbsorbesParClub'),
                  ),
              )
            }}
            disabled={!editable || busy}
            label={tr('paymentSettings.joueursPaientFrais')}
            detail={
              payments.feePaidByPlayer
                ? tr('paymentSettings.ajoutesPartChaqueJoueur', {
                    feeCents: euros(payments.feeCents),
                  })
                : tr('paymentSettings.clubAbsorbeIlsSont')
            }
          />
          <Meta>{tr('paymentSettings.chaqueJoueurPaieSa')}</Meta>
          <View style={styles.inline}>
            <Meta>{tr('paymentSettings.memesFraisDecouverteClub')}</Meta>
            <TextLink
              label={tr('paymentSettings.voirAbonnement')}
              tone="piste"
              onPress={() => {
                onClose()
                router.push('/abonnement')
              }}
            />
          </View>

          <SectionTitle>{tr('paymentSettings.remboursements')}</SectionTitle>
          <View style={styles.inline}>
            <View style={styles.grow}>
              <Field
                label={tr('paymentSettings.rembourseJusquVideNon')}
                value={refundDays}
                onChangeText={setRefundDays}
                keyboardType="number-pad"
                editable={editable}
                hint={tr('paymentSettings.joursAvantTournoi60')}
              />
            </View>
            <View style={styles.grow}>
              <Field
                label={tr('paymentSettings.retenueParPaire')}
                value={retained}
                onChangeText={setRetained}
                keyboardType="decimal-pad"
                editable={editable}
                hint={tr('paymentSettings.gardeeParClub100')}
              />
            </View>
          </View>
          <View style={styles.preview}>
            <Text style={styles.previewKicker}>{tr('paymentSettings.afficheJoueurs')}</Text>
            <Text style={styles.previewText}>
              {invalid
                ? tr('paymentSettings.valeursInvalides')
                : refundPolicyText(days, Number.isNaN(retainedCents) ? 0 : retainedCents)}
            </Text>
            <Meta>{tr('paymentSettings.rembourseSurCarteOrigine')}</Meta>
          </View>

          <View style={styles.disputesHead}>
            <SectionTitle style={styles.grow}>{tr('paymentSettings.litigesStripe')}</SectionTitle>
            <Text style={[styles.count, payments.disputes.length > 0 && styles.alert]}>
              {tr('paymentSettings.cours', { n: payments.disputes.length })}
            </Text>
          </View>
          {payments.disputes.map((d) => (
            <View key={d.paymentId} style={styles.dispute}>
              <Text style={styles.disputeName}>{d.tournament}</Text>
              <Text style={styles.disputeAmount}>{euros(d.amountCents)}</Text>
            </View>
          ))}
          {payments.disputes.length ? (
            <Meta>{tr('paymentSettings.traiterDansTableauBord')}</Meta>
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
