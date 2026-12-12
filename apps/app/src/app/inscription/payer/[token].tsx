import { colors, fonts, Kicker, Meta, rules, useToastError } from '@padelja/design-system'
import type { SharePage } from '@padelja/shared'
import { Link, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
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

/**
 * Lien de paiement d'un joueur (paiement par joueur) : il règle sa part, ou celle des deux. Reçu
 * par e-mail à l'inscription, quand le JA forme la paire, ou en relance si le partenaire tarde.
 */
export default function PayerPart() {
  const { token, paiement } = useLocalSearchParams<{ token: string; paiement?: string }>()
  const [page, setPage] = useState<SharePage | null>(null)
  const [error, setError] = useToastError()

  useEffect(() => {
    api
      .GET('/public/shares/{payToken}', { params: { path: { payToken: token } } })
      .then((res) => (res.data ? setPage(res.data) : setError(errorMessage(res.error))))
  }, [token])

  const all = page?.shares.every((s) => s.remainingCents === 0)
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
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
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.papier },
  content: { padding: 24, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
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
