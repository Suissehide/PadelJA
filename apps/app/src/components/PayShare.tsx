import {
  colors,
  fonts,
  Kicker,
  Meta,
  rules,
  SidePanel,
  useToastError,
} from '@padelja/design-system'
import type { MessageKey, SharePage } from '@padelja/shared'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SharesToPay } from '@/components/SharesToPay'
import { api, errorMessage } from '@/lib/api'
import { longDateTime, useT } from '@/lib/i18n'
import { confirmPayment, payShare } from '@/lib/payments'

/** « Payer ma part » en panneau latéral (Mes tournois). */
export function PaySharePanel({ token, onClose }: { token: string | null; onClose: () => void }) {
  const t = useT()
  return (
    <SidePanel
      open={!!token}
      onClose={onClose}
      label={t('reg.payMine')}
      width={480}
      head={<Text style={styles.panelTitle}>{t('pay.title')}</Text>}
    >
      {token ? <PayShare token={token} /> : null}
    </SidePanel>
  )
}

/**
 * Lien de paiement d'un joueur (paiement par joueur) : il règle sa part, ou celle des deux. Reçu
 * par e-mail à l'inscription, quand le JA forme la paire, ou en relance si le partenaire tarde.
 */
export function PayShare({
  token,
  paiement,
  session,
}: {
  token: string
  paiement?: string
  /** Session Stripe Checkout au retour d'un paiement. */
  session?: string
}) {
  const t = useT()
  const [page, setPage] = useState<SharePage | null>(null)
  const [error, setError] = useToastError()

  useEffect(() => {
    confirmPayment(token, session)
      .then(() => api.GET('/public/shares/{payToken}', { params: { path: { payToken: token } } }))
      .then((res) => (res.data ? setPage(res.data) : setError(errorMessage(res.error))))
  }, [token, session])

  const all = page?.shares.every((s) => s.remainingCents === 0)
  return (
    <View style={styles.content}>
      {page ? (
        <>
          <Kicker>
            {page.tournament.toUpperCase()} · {t.label(page.eventLabel)}
          </Kicker>
          <Text style={styles.title}>
            {page.status === 'CONFIRMED'
              ? t(all ? 'manage.paid' : 'pay.spotHeld')
              : t(`regStatus.${page.status}` as MessageKey)}
          </Text>
          {paiement === 'ok' ? <Text style={styles.ok}>{t('manage.paymentReceived')}</Text> : null}
          {page.payable && page.payBefore ? (
            <Meta>{t('pay.before', { date: longDateTime(t, page.payBefore) })}</Meta>
          ) : null}
          <SharesToPay
            shares={page.shares}
            feeCents={page.feeCents}
            mine={page.shareId}
            payable={page.payable}
            onPay={(shareId) => payShare(token, shareId === null, setError)}
          />
          <Link href={{ pathname: '/t/[code]', params: { code: page.code } }} style={styles.link}>
            {t('common.tournamentPage')}
          </Link>
        </>
      ) : error ? (
        <Meta>{error}</Meta>
      ) : (
        <Meta>{t('common.loading')}</Meta>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  panelTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.encre },
  title: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 52,
    textTransform: 'uppercase',
    color: colors.encre,
    borderBottomWidth: rules.section,
    borderColor: colors.encre,
    paddingBottom: 8,
  },
  ok: { fontFamily: fonts.monoMedium, fontSize: 15, color: colors.piste },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    color: colors.encre,
    textDecorationLine: 'underline',
  },
})
