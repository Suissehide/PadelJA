import {
  colors,
  fonts,
  Kicker,
  Meta,
  rules,
  SidePanel,
  useToastError,
} from '@padelja/design-system'
import type { SharePage } from '@padelja/shared'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SharesToPay } from '@/components/SharesToPay'
import { api, errorMessage } from '@/lib/api'
import { payShare } from '@/lib/payments'

const STATUS: Record<string, string> = {
  CONFIRMED: 'Place réservée',
  WILDCARD: 'Inscrite (wild card)',
  QUALIFYING: 'Qualifications',
  WAITLIST: 'Liste d’attente',
  PENDING_VALIDATION: 'En attente de validation',
  WITHDRAWN: 'Désistée',
  SOLO: 'En attente d’un partenaire',
}

/** « Payer ma part » en panneau latéral (Mes tournois). */
export function PaySharePanel({ token, onClose }: { token: string | null; onClose: () => void }) {
  return (
    <SidePanel
      open={!!token}
      onClose={onClose}
      label="Payer ma part"
      width={480}
      head={<Text style={styles.panelTitle}>PAYER MA PART</Text>}
    >
      {token ? <PayShare token={token} /> : null}
    </SidePanel>
  )
}

/**
 * Lien de paiement d'un joueur (paiement par joueur) : il règle sa part, ou celle des deux. Reçu
 * par e-mail à l'inscription, quand le JA forme la paire, ou en relance si le partenaire tarde.
 */
export function PayShare({ token, paiement }: { token: string; paiement?: string }) {
  const [page, setPage] = useState<SharePage | null>(null)
  const [error, setError] = useToastError()

  useEffect(() => {
    api
      .GET('/public/shares/{payToken}', { params: { path: { payToken: token } } })
      .then((res) => (res.data ? setPage(res.data) : setError(errorMessage(res.error))))
  }, [token])

  const all = page?.shares.every((s) => s.remainingCents === 0)
  return (
    <View style={styles.content}>
      {page ? (
        <>
          <Kicker>
            {page.tournament.toUpperCase()} · {page.eventLabel}
          </Kicker>
          <Text style={styles.title}>
            {all && page.status === 'CONFIRMED' ? 'Inscription payée' : STATUS[page.status]}
          </Text>
          {paiement === 'ok' ? (
            <Text style={styles.ok}>Paiement reçu : la confirmation arrive par e-mail.</Text>
          ) : null}
          {page.payable && page.payBefore ? (
            <Meta>
              À régler avant le{' '}
              {new Date(page.payBefore).toLocaleString('fr-FR', {
                dateStyle: 'full',
                timeStyle: 'short',
              })}
              , sinon la place passe à la paire suivante.
            </Meta>
          ) : null}
          <SharesToPay
            shares={page.shares}
            feeCents={page.feeCents}
            mine={page.shareId}
            payable={page.payable}
            onPay={(shareId) => payShare(token, shareId === null, setError)}
          />
          <Link href={{ pathname: '/t/[code]', params: { code: page.code } }} style={styles.link}>
            Page du tournoi
          </Link>
        </>
      ) : error ? (
        <Meta>{error}</Meta>
      ) : (
        <Meta>Chargement…</Meta>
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
