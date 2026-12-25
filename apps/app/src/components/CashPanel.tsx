import {
  Button,
  Choices,
  ConfirmDialog,
  colors,
  Field,
  fonts,
  PaymentTag,
  rules,
  TextLink,
  useToast,
} from '@padelja/design-system'
import {
  type CashPair,
  type CashPayment,
  MANUAL_METHODS,
  ON_SITE_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@padelja/shared'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'

type Method = (typeof MANUAL_METHODS)[number]
const euros = (c: number) =>
  (c / 100).toLocaleString(localeTag(), { style: 'currency', currency: 'EUR' })
const toCents = (v: string) => Math.round(Number(v.replace(',', '.').replace(/\s|€/g, '')) * 100)
const plain = (c: number) => (c / 100).toFixed(2).replace('.', ',')
/** Encaisser : de l'argent reçu, donc sans « offert » (qui a son propre bouton). */
const cashOptions = () =>
  ON_SITE_METHODS.map((m) => ({
    value: m,
    label: tr.label(PAYMENT_METHOD_LABELS[m] ?? m),
  }))
const methodOptions = () =>
  MANUAL_METHODS.map((m) => ({
    value: m,
    label: tr.label(PAYMENT_METHOD_LABELS[m] ?? m),
  }))
/** Un paiement saisi à la main qui compte encore (pas annulé). */
const live = (p: CashPayment) => p.status !== 'CANCELLED'
/** Paiement en ligne que Stripe peut encore rembourser. */
const stripeRefundable = (p: CashPayment) =>
  p.stripe && ['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(p.status)

type Form =
  | { kind: 'add'; method: Method; amount: string; note: string; shareId?: string }
  | { kind: 'edit'; id: string; method: Method; amount: string; refunded: string; note: string }
  | { kind: 'refund'; id: string; partial: boolean; amount: string; reason: string }

/**
 * Fiche caisse d'une paire : état, paiements un par un, et les changements d'état possibles.
 * Sur place (saisi à la main) : encaisser, offrir, corriger le mode ou le montant, noter l'argent
 * rendu, annuler, rétablir. En ligne : Stripe fait foi, seul le remboursement par Stripe (confirmé)
 * et la relecture de Stripe sont proposés, pour ne jamais désynchroniser la caisse et Stripe.
 */
export function CashPanel({
  tournamentId,
  pair,
  onChange,
}: {
  tournamentId: string
  pair: CashPair
  onChange: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState<Form | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const path = (paymentId: string) => ({ params: { path: { tournamentId, paymentId } } })

  /** Appel, toast de succès ou d'erreur, puis rechargement de la caisse. */
  async function run(call: () => Promise<{ error?: unknown }>, success: string) {
    setBusy(true)
    const { error } = await call()
    setBusy(false)
    if (error) return toast.error(errorMessage(error as never))
    toast.success(success)
    setForm(null)
    setConfirm(false)
    onChange()
  }

  const add = (f: Extract<Form, { kind: 'add' }>) => {
    const cents = f.amount ? toCents(f.amount) : undefined
    if (cents !== undefined && !(cents > 0)) return toast.error(tr('cashPanel.montantInvalide'))
    const share = pair.shares.find((x) => x.id === f.shareId)
    const left = share ? share.remainingCents : pair.remainingCents
    const amount = cents ?? left
    return run(
      () =>
        api.POST('/tournaments/{tournamentId}/payments/on-site', {
          params: { path: { tournamentId } },
          body: {
            teamId: pair.teamId,
            method: f.method,
            amountCents: cents,
            note: f.note || undefined,
            shareId: f.shareId,
            clientRef: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          },
        }),
      `${euros(amount)} ${f.method === 'WAIVED' ? tr('cashPanel.offerts') : tr('cashPanel.encaisses', { method: tr.label(PAYMENT_METHOD_LABELS[f.method]) })}${share ? tr('cashPanel.part', { player: share.player }) : ''}`,
    )
  }

  const save = (f: Extract<Form, { kind: 'edit' }>) => {
    const amountCents = toCents(f.amount)
    const refundedCents = f.method === 'WAIVED' ? 0 : toCents(f.refunded || '0')
    if (!(amountCents > 0) || !(refundedCents >= 0))
      return toast.error(tr('cashPanel.montantInvalide'))
    return run(
      () =>
        api.PATCH('/tournaments/{tournamentId}/payments/{paymentId}', {
          ...path(f.id),
          body: { method: f.method, amountCents, refundedCents, note: f.note || null },
        }),
      tr('cashPanel.paiementCorrige'),
    )
  }

  const setStatus = (p: CashPayment, status: 'SUCCEEDED' | 'CANCELLED') =>
    run(
      () =>
        api.PATCH('/tournaments/{tournamentId}/payments/{paymentId}', {
          ...path(p.id),
          body: { status },
        }),
      status === 'CANCELLED' ? tr('cashPanel.saisieAnnuleeElleNe') : tr('cashPanel.saisieRetablie'),
    )

  const refund = (f: Extract<Form, { kind: 'refund' }>, p: CashPayment) => {
    const cents = f.partial ? toCents(f.amount) : undefined
    if (f.partial && !(cents && cents > 0)) return toast.error(tr('cashPanel.montantInvalide'))
    const left = p.grossCents - p.refundedCents
    return run(
      () =>
        api.POST('/tournaments/{tournamentId}/payments/{paymentId}/refund', {
          ...path(p.id),
          body: {
            amountCents: cents,
            reason: f.reason.trim() || 'Remboursement par le juge-arbitre',
          },
        }),
      p.stripe
        ? tr('cashPanel.remboursesParStripe', { left: euros(cents ?? left) })
        : tr('cashPanel.rendusNotes', { left: euros(cents ?? left) }),
    )
  }

  const sync = (p: CashPayment) =>
    run(
      () => api.POST('/tournaments/{tournamentId}/payments/{paymentId}/sync', path(p.id)),
      tr('cashPanel.paiementReluSurStripe'),
    )

  const target =
    form && form.kind !== 'add' ? pair.payments.find((p) => p.id === form.id) : undefined
  const paid = pair.onlineCents + pair.onSiteCents + pair.waivedCents

  return (
    <View style={styles.panel}>
      <View style={styles.card}>
        <Text style={styles.team}>{pair.team}</Text>
        <Text style={styles.body}>
          {pair.event}
          {pair.withdrawn ? tr('cashPanel.paireRetiree') : ''}
        </Text>
        <View style={styles.inline}>
          <PaymentTag state={pair.state} />
          <Text style={styles.body}>
            {tr('cashPanel.regle', {
              dueCents: euros(pair.dueCents),
              paid: euros(paid),
              remainingCents: pair.remainingCents
                ? tr('cashPanel.reste', { remainingCents: euros(pair.remainingCents) })
                : '',
            })}
          </Text>
        </View>
        {pair.shares.map((x) => (
          <View key={x.id} style={styles.share}>
            <View style={styles.grow}>
              <Text style={styles.label} numberOfLines={1}>
                {x.player}
              </Text>
              <Text style={styles.small}>
                {euros(x.priceCents)}
                {x.rateLabel ? ` · ${x.rateLabel}` : ''}
              </Text>
            </View>
            {x.remainingCents > 0 ? (
              <TextLink
                label={tr('cashPanel.encaisser', { remainingCents: euros(x.remainingCents) })}
                onPress={() =>
                  setForm({ kind: 'add', method: 'CASH', amount: '', note: '', shareId: x.id })
                }
              />
            ) : (
              <Text style={styles.small}>{tr('cashPanel.regle2')}</Text>
            )}
          </View>
        ))}
        {pair.state === 'trop_percu' ? (
          <Text style={styles.warn}>{tr('cashPanel.paireVersePlusQue')}</Text>
        ) : null}
      </View>

      <Text style={styles.h3}>{tr('ja.paiements')}</Text>
      {pair.payments.length ? null : (
        <Text style={styles.body}>{tr('cashPanel.aucunPaiementPourInstant')}</Text>
      )}
      {pair.payments.map((p) => (
        <View key={p.id} style={[styles.line, !live(p) && styles.off]}>
          <View style={styles.inline}>
            <Text style={[styles.label, styles.grow]}>
              {tr.label(PAYMENT_METHOD_LABELS[p.method] ?? p.method)} {euros(p.grossCents)}
            </Text>
            <Text style={[styles.small, p.status !== 'SUCCEEDED' && styles.alert]}>
              {tr.label(PAYMENT_STATUS_LABELS[p.status] ?? p.status)}
            </Text>
          </View>
          <Text style={styles.small}>
            {new Date(p.at).toLocaleString(localeTag(), {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
            {p.shareId
              ? tr('cashPanel.part', {
                  player: pair.shares.find((x) => x.id === p.shareId)?.player ?? '?',
                })
              : pair.shares.length > 1
                ? tr('cashPanel.pourPaire')
                : ''}
            {p.refundedCents
              ? ` · ${tr('cashPanel.rendus', { amount: euros(p.refundedCents) })}`
              : ''}
            {p.note ? ` · ${p.note}` : ''}
          </Text>
          <View style={styles.actions}>
            {p.stripe ? (
              <>
                {stripeRefundable(p) ? (
                  <TextLink
                    label={tr('ja.rembourser')}
                    onPress={() =>
                      setForm({ kind: 'refund', id: p.id, partial: false, amount: '', reason: '' })
                    }
                  />
                ) : null}
                <TextLink
                  label={tr('cashPanel.relireStripe')}
                  onPress={() => sync(p)}
                  disabled={busy}
                />
                <Text style={styles.small}>{tr('cashPanel.tenuParStripe')}</Text>
              </>
            ) : live(p) ? (
              <>
                <TextLink
                  label={tr('common.edit')}
                  onPress={() =>
                    setForm({
                      kind: 'edit',
                      id: p.id,
                      method: p.method as Method,
                      amount: plain(p.grossCents),
                      refunded: p.refundedCents ? plain(p.refundedCents) : '',
                      note: p.note ?? '',
                    })
                  }
                />
                {p.method !== 'WAIVED' && p.refundedCents < p.grossCents ? (
                  <TextLink
                    label={tr('cashPanel.rendre')}
                    onPress={() =>
                      setForm({ kind: 'refund', id: p.id, partial: false, amount: '', reason: '' })
                    }
                  />
                ) : null}
                <TextLink
                  label={tr('common.cancel')}
                  tone="alerte"
                  onPress={() => setStatus(p, 'CANCELLED')}
                  disabled={busy}
                />
              </>
            ) : (
              <TextLink
                label={tr('ja.retablir')}
                onPress={() => setStatus(p, 'SUCCEEDED')}
                disabled={busy}
              />
            )}
          </View>

          {form?.kind === 'edit' && form.id === p.id ? (
            <View style={styles.form}>
              <Choices
                size="petit"
                options={methodOptions()}
                value={form.method}
                onChange={(method) => setForm({ ...form, method })}
              />
              <Field
                label={tr('cashPanel.montantEncaisse')}
                value={form.amount}
                onChangeText={(amount) => setForm({ ...form, amount })}
                keyboardType="decimal-pad"
              />
              {form.method !== 'WAIVED' ? (
                <Field
                  label={tr('cashPanel.dejaRenduPaire')}
                  value={form.refunded}
                  onChangeText={(refunded) => setForm({ ...form, refunded })}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                />
              ) : null}
              <Field
                label={tr('ja.note')}
                value={form.note}
                onChangeText={(note) => setForm({ ...form, note })}
                placeholder={tr('common.optional')}
              />
              <View style={styles.inline}>
                <Button
                  label={tr('common.cancel')}
                  variant="contour"
                  onPress={() => setForm(null)}
                />
                <Button label={tr('common.save')} onPress={() => save(form)} disabled={busy} />
              </View>
            </View>
          ) : null}

          {form?.kind === 'refund' && form.id === p.id ? (
            <View style={styles.form}>
              <Choices
                size="petit"
                options={[
                  { value: 'total', label: tr('common.total') },
                  { value: 'partial', label: tr('cashPanel.partiel') },
                ]}
                value={form.partial ? 'partial' : 'total'}
                onChange={(v) => setForm({ ...form, partial: v === 'partial', amount: '' })}
              />
              {form.partial ? (
                <Field
                  label={tr('cashPanel.montant')}
                  value={form.amount}
                  onChangeText={(amount) => setForm({ ...form, amount })}
                  keyboardType="decimal-pad"
                  placeholder={plain(p.grossCents - p.refundedCents)}
                />
              ) : null}
              <Field
                label={tr('ja.motif')}
                value={form.reason}
                onChangeText={(reason) => setForm({ ...form, reason })}
                placeholder={'Remboursement par le juge-arbitre'}
              />
              <Text style={styles.body}>
                {p.stripe
                  ? tr('cashPanel.rembourseParStripeSur')
                  : tr('cashPanel.noteArgentRenduMain')}
              </Text>
              <View style={styles.inline}>
                <Button
                  label={tr('common.cancel')}
                  variant="contour"
                  onPress={() => setForm(null)}
                />
                <Button
                  label={p.stripe ? tr('cashPanel.rembourser') : tr('cashPanel.noterRendu')}
                  variant={p.stripe ? 'alerte' : 'noir'}
                  onPress={() => (p.stripe ? setConfirm(true) : refund(form, p))}
                  disabled={busy}
                />
              </View>
            </View>
          ) : null}
        </View>
      ))}

      {form?.kind === 'add' && form.method === 'WAIVED' ? (
        <View style={styles.form}>
          <Text style={styles.h3}>{tr('cashPanel.offrirInscription')}</Text>
          <Text style={styles.body}>{tr('cashPanel.paireNePaiePas')}</Text>
          <Field
            label={tr('cashPanel.montantOffert')}
            value={form.amount}
            onChangeText={(amount) => setForm({ ...form, amount })}
            keyboardType="decimal-pad"
            placeholder={tr('cashPanel.toutReste', { remainingCents: plain(pair.remainingCents) })}
          />
          <Field
            label={tr('ja.motif')}
            value={form.note}
            onChangeText={(note) => setForm({ ...form, note })}
            placeholder={tr('cashPanel.wildCardOrganisateurGeste')}
          />
          <View style={styles.inline}>
            <Button label={tr('common.cancel')} variant="contour" onPress={() => setForm(null)} />
            <Button label={tr('cashPanel.offrir')} onPress={() => add(form)} disabled={busy} />
          </View>
        </View>
      ) : form?.kind === 'add' ? (
        <View style={styles.form}>
          <Text style={styles.h3}>
            {tr('cashPanel.encaisserSurPlace', {
              paire: form.shareId
                ? tr('cashPanel.part', {
                    player: pair.shares.find((x) => x.id === form.shareId)?.player ?? '',
                  })
                : tr('cashPanel.pourPaire'),
            })}
          </Text>
          <Choices
            size="petit"
            options={cashOptions()}
            value={form.method}
            onChange={(method) => setForm({ ...form, method })}
          />
          <Field
            label={tr('cashPanel.montant')}
            value={form.amount}
            onChangeText={(amount) => setForm({ ...form, amount })}
            keyboardType="decimal-pad"
            placeholder={tr('cashPanel.toutReste', {
              remainingCents: plain(
                pair.shares.find((x) => x.id === form.shareId)?.remainingCents ??
                  pair.remainingCents,
              ),
            })}
          />
          <Field
            label={tr('ja.note')}
            value={form.note}
            onChangeText={(note) => setForm({ ...form, note })}
            placeholder={tr('cashPanel.facultatifCheque')}
          />
          <View style={styles.inline}>
            <Button label={tr('common.cancel')} variant="contour" onPress={() => setForm(null)} />
            <Button label={tr('ja.encaisser')} onPress={() => add(form)} disabled={busy} />
          </View>
        </View>
      ) : pair.remainingCents > 0 ? (
        <View style={styles.inline}>
          <Button
            label={tr('cashPanel.encaisser', { remainingCents: euros(pair.remainingCents) })}
            onPress={() => setForm({ kind: 'add', method: 'CASH', amount: '', note: '' })}
          />
          <TextLink
            label={tr('cashPanel.offrirInscription')}
            onPress={() => setForm({ kind: 'add', method: 'WAIVED', amount: '', note: '' })}
          />
        </View>
      ) : (
        <TextLink
          label={tr('cashPanel.ajouterEncaissement')}
          onPress={() => setForm({ kind: 'add', method: 'CASH', amount: '', note: '' })}
        />
      )}

      <ConfirmDialog
        open={confirm && form?.kind === 'refund' && !!target}
        title={tr('cashPanel.rembourserParStripe')}
        message={
          form?.kind === 'refund' && target
            ? tr('cashPanel.remboursesSurCarteOrigine', {
                team: pair.team,
                refundedCents:
                  form.partial && form.amount
                    ? `${form.amount} €`
                    : euros(target.grossCents - target.refundedCents),
              })
            : ''
        }
        confirmLabel={tr('ja.rembourser')}
        onConfirm={() => form?.kind === 'refund' && target && refund(form, target)}
        onClose={() => setConfirm(false)}
        disabled={busy}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { gap: 14 },
  card: {
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 14,
    gap: 6,
  },
  team: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  h3: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    color: colors.grisTexte,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderColor: colors.grisFond,
  },
  line: { gap: 4, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.grisFond },
  off: { opacity: 0.55 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap', paddingTop: 2 },
  grow: { flex: 1 },
  form: { gap: 10, paddingTop: 6 },
  label: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  small: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
  alert: { color: colors.alerte },
  body: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, color: colors.encre },
  warn: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, color: colors.alerte },
})
