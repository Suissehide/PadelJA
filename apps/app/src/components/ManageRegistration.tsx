import {
  Button,
  colors,
  ErrorText,
  Field,
  fonts,
  Kicker,
  Meta,
  rules,
  SidePanel,
  useToastError,
  useToastSuccess,
} from '@padelja/design-system'
import type { AvailabilitySlots, ManagedRegistration, MessageKey } from '@padelja/shared'
import { Link } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { PostponedAnswer } from '@/components/PostponedAnswer'
import { SharesToPay } from '@/components/SharesToPay'
import { api, errorMessage } from '@/lib/api'
import { longDateTime, useT } from '@/lib/i18n'
import { confirmPayment, payOnline, payShare } from '@/lib/payments'

/**
 * « Gérer mon inscription » en panneau latéral (inscription, Mes tournois). Les disponibilités
 * ne s'y règlent pas : elles viennent du profil joueur, envoyées telles quelles à l'enregistrement.
 */
export function ManageRegistrationPanel({
  token,
  onClose,
  onEditPair,
  onChange,
}: {
  /** null : panneau fermé. */
  token: string | null
  onClose: () => void
  onEditPair?: () => void
  onChange?: (r: ManagedRegistration) => void
}) {
  const t = useT()
  return (
    <SidePanel
      open={!!token}
      onClose={onClose}
      label={t('reg.manage')}
      width={480}
      head={<Text style={styles.panelTitle}>{t('manage.title')}</Text>}
    >
      {token ? (
        <ManageRegistration token={token} onEditPair={onEditPair} onChange={onChange} />
      ) : null}
    </SidePanel>
  )
}

/**
 * Gestion d'une inscription en ligne (PJA-53) : voir, modifier le contact, payer, se désister,
 * sans compte. Page du lien envoyé par e-mail, ou panneau latéral après l'inscription.
 */
export function ManageRegistration({
  token,
  paiement,
  session,
  onChange,
  onEditPair,
}: {
  token: string
  paiement?: string
  /** Session Stripe Checkout au retour d'un paiement. */
  session?: string
  /** Inscription relue après chaque action (désistement compris). */
  onChange?: (r: ManagedRegistration) => void
  /** Retour au formulaire d'inscription (rien de payé) : la paire se modifie là. */
  onEditPair?: () => void
}) {
  const t = useT()
  const [r, setR] = useState<ManagedRegistration | null>(null)
  const [form, setForm] = useState<{
    email: string
    phone: string
    availability: string
    availabilitySlots: AvailabilitySlots
  }>({ email: '', phone: '', availability: '', availabilitySlots: null })
  const [confirm, setConfirm] = useState(false)
  const [, setMessage] = useToastSuccess()
  const [error, setError] = useToastError()

  // Rappel du parent gardé en ref : une fonction neuve à chaque rendu ne relance pas la lecture
  const changed = useRef(onChange)
  changed.current = onChange
  const show = useCallback((data: ManagedRegistration) => {
    setR(data)
    changed.current?.(data)
    setForm({
      email: data.email ?? '',
      phone: data.phone ?? '',
      availability: data.availability ?? '',
      availabilitySlots: data.availabilitySlots,
    })
  }, [])
  useEffect(() => {
    confirmPayment(token, session)
      .then(() => api.GET('/public/registrations/{token}', { params: { path: { token } } }))
      .then((res) => (res.data ? show(res.data) : setError(errorMessage(res.error))))
  }, [token, session, show])

  async function save() {
    setError(null)
    const res = await api.PUT('/public/registrations/{token}', {
      params: { path: { token } },
      body: form,
    })
    if (res.data) {
      show(res.data)
      setMessage(t('manage.contactSaved'))
    } else setError(errorMessage(res.error))
  }

  /** Place offerte depuis la liste d'attente : la paire la confirme avant l'échéance. */
  async function accept() {
    setError(null)
    const res = await api.POST('/public/registrations/{token}/confirm', {
      params: { path: { token } },
    })
    if (res.data) {
      show(res.data)
      setMessage(t('manage.spotConfirmed'))
    } else setError(errorMessage(res.error))
  }

  /** Tournoi reporté : la paire garde sa place à la nouvelle date. */
  async function keepPostponed() {
    setError(null)
    const res = await api.POST('/public/registrations/{token}/postpone/confirm', {
      params: { path: { token } },
    })
    if (res.data) {
      show(res.data)
      setMessage(t('postponed.confirmed'))
    } else setError(errorMessage(res.error))
  }

  async function withdraw() {
    setError(null)
    const res = await api.POST('/public/registrations/{token}/withdraw', {
      params: { path: { token } },
    })
    setConfirm(false)
    if (res.data) {
      show(res.data)
      setMessage(t('manage.withdrawn'))
    } else setError(errorMessage(res.error))
  }

  return (
    <View style={styles.content}>
      {r ? (
        <>
          <Kicker>
            {r.tournament.toUpperCase()} · {t.label(r.eventLabel)}
          </Kicker>
          <Text style={styles.title}>
            {r.cancelled ? t('cancelled.entry') : t(`regStatus.${r.status}` as MessageKey)}
            {r.status === 'WAITLIST' && r.waitlistRank
              ? ` ${t('manage.rank', { n: r.waitlistRank })}`
              : ''}
          </Text>
          {r.cancelled ? <Meta>{t('mail.notice.online')}</Meta> : null}
          {r.postponed && !r.cancelled ? (
            <PostponedAnswer
              postponed={r.postponed}
              canChange={r.canChange}
              pair
              onKeep={keepPostponed}
              onLeave={withdraw}
            />
          ) : null}
          {r.players.map((p) => (
            <Text key={p.licence} style={styles.big}>
              {p.lastName} {p.firstName} <Meta>· {p.licence}</Meta>
            </Text>
          ))}
          {onEditPair && r.canChange && r.shares.every((x) => x.remainingCents === x.priceCents) ? (
            <Button label={t('reg.editPair')} variant="contour" onPress={onEditPair} />
          ) : null}
          {r.status === 'SOLO' ? <Meta>{t('manage.soloHint')}</Meta> : null}
          {r.paid && r.shares.some((x) => x.priceCents > 0) ? (
            <Text style={styles.ok}>{t('manage.paid')}</Text>
          ) : paiement === 'ok' ? (
            <Text style={styles.ok}>{t('manage.paymentReceived')}</Text>
          ) : null}
          {r.amountDueCents && r.offerExpiresAt ? (
            <View style={styles.block}>
              <Text style={styles.ok}>
                {t('manage.payBefore', { date: longDateTime(t, r.offerExpiresAt) })}
              </Text>
              <SharesToPay
                shares={r.shares}
                feeCents={r.feeCents}
                payable
                onPay={(shareId) => {
                  const share = r.shares.find((x) => x.id === shareId)
                  if (share) payShare(share.payUrl.split('/').pop() ?? '', false, setError)
                  else payOnline(token, setError)
                }}
                onCopy={(url) => {
                  navigator.clipboard?.writeText(url)
                  setMessage(t('manage.linkCopied'))
                }}
              />
            </View>
          ) : r.offerExpiresAt ? (
            <View style={styles.block}>
              <Text style={styles.ok}>
                {t('manage.confirmBefore', { date: longDateTime(t, r.offerExpiresAt) })}
              </Text>
              <Button label={t('manage.confirmSpot')} onPress={accept} />
            </View>
          ) : null}
          {r.canChange ? (
            <>
              <View style={styles.block}>
                <Kicker>{t('manage.captainContact')}</Kicker>
                <Field
                  label={t('player.email')}
                  value={form.email}
                  onChangeText={(email) => setForm({ ...form, email })}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <Field
                  label={t('player.phone')}
                  value={form.phone}
                  onChangeText={(phone) => setForm({ ...form, phone })}
                  keyboardType="phone-pad"
                />
                <Button label={t('common.save')} variant="contour" onPress={save} />
              </View>
              {/* Report sans réponse : le désistement se fait dans l'encadré, remboursé en totalité */}
              {r.postponed && !r.postponed.confirmed ? null : (
                <View style={styles.block}>
                  {confirm ? (
                    <>
                      <Meta>{t('manage.withdrawHint')}</Meta>
                      <Button label={t('manage.withdrawConfirm')} onPress={withdraw} />
                      <Button
                        label={t('common.cancel')}
                        variant="discret"
                        onPress={() => setConfirm(false)}
                      />
                    </>
                  ) : (
                    <Button
                      label={t('manage.withdraw')}
                      variant="discret"
                      onPress={() => setConfirm(true)}
                    />
                  )}
                </View>
              )}
            </>
          ) : r.status !== 'WITHDRAWN' && !r.postponed ? (
            <Meta>{t('manage.locked')}</Meta>
          ) : null}
          <Link href={{ pathname: '/t/[code]', params: { code: r.code } }} style={styles.link}>
            {t('common.tournamentPage')}
          </Link>
        </>
      ) : error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  panelTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  title: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 58,
    textTransform: 'uppercase',
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  block: { gap: 10, borderTopWidth: rules.ligne, borderColor: colors.encre, paddingTop: 12 },
  big: { fontFamily: fonts.monoMedium, fontSize: 18, color: colors.encre },
  ok: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
})
