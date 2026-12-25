import { colors, fonts, rules } from '@padelja/design-system'
import type { ClubPayments, MyClub, ClubTools as Tools } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { PaymentDialog, paymentsTag } from '@/components/PaymentSettings'
import { api } from '@/lib/api'
import { tr } from '@/lib/i18n'

type Tone = 'live' | 'late' | 'plain' | 'called'
type Card = {
  key: string
  title: string
  description: string
  status: string
  tone: Tone
  action: string
  /** Club Pro pas souscrit : carte grisée. */
  locked?: boolean
  onPress: () => void
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Outils du club en cartes rangées par usage, chacune avec son état (« 2 en cours », « Stripe actif »)
 * ou, quand rien n'est encore fait, l'action à faire. Réservé aux admins et JAP.
 */
export function ClubTools({
  club,
  payments,
  onPayments,
  desktop,
}: {
  club: MyClub
  payments: ClubPayments | null
  onPayments: (p: ClubPayments) => void
  onError: (message: string) => void
  desktop: boolean
}) {
  const [tools, setTools] = useState<Tools | null>(null)
  const [paymentsOpen, setPaymentsOpen] = useState(false)
  const isAdmin = club.roles.includes('ADMIN')

  useEffect(() => {
    api
      .GET('/clubs/{clubId}/tools', { params: { path: { clubId: club.id } } })
      .then((res) => setTools(res.data ?? null))
  }, [club.id])

  const go = (href: Href) => () => router.push(href)
  const leagues = tools?.leagues
  const groups: { title: string; cards: Card[] }[] = [
    {
      title: tr('clubTools.competitionsAnimations'),
      cards: [
        {
          key: 'ligues',
          title: tr('ja.ligues'),
          description: tr('clubTools.championnatInterneSurPlusieurs'),
          ...(leagues?.running
            ? {
                status: tr('clubTools.cours', { running: leagues.running }),
                tone: 'live' as const,
                action: tr('clubTools.ouvrir'),
              }
            : leagues?.total
              ? {
                  status: plural(
                    leagues.total,
                    tr('clubTools.terminee'),
                    tr('clubTools.terminees'),
                  ),
                  tone: 'plain' as const,
                  action: tr('clubTools.ouvrir'),
                }
              : {
                  status: tr('clubTools.aucuneLigue'),
                  tone: 'plain' as const,
                  action: tr('clubTools.creer'),
                }),
          onPress: go({ pathname: '/ligues/[club]', params: { club: club.id } }),
        },
        {
          key: 'circuits',
          title: tr('ja.circuits'),
          description: tr('clubTools.etapesDansPlusieursClubs'),
          ...(tools?.circuits
            ? {
                status: tr.n('ja.circuitsN', tools.circuits),
                tone: 'plain' as const,
                action: tr('clubTools.ouvrir'),
              }
            : {
                status: tr('clubTools.aucunCircuit'),
                tone: 'plain' as const,
                action: tr('clubTools.creer'),
              }),
          onPress: go({ pathname: '/circuits/[club]', params: { club: club.id } }),
        },
        {
          key: 'animations',
          title: tr('ja.animations'),
          description: tr('clubTools.americanoMexicanoMontanteLancees'),
          ...(tools?.animations.lastOn
            ? {
                status: tr('clubTools.derniere', { lastOn: dayMonth(tools.animations.lastOn) }),
                tone: 'plain' as const,
                action: tr('clubTools.ouvrir'),
              }
            : {
                status: tr('clubTools.jamaisLancee'),
                tone: 'plain' as const,
                action: tr('ja.lancer'),
              }),
          onPress: go({ pathname: '/animations/[club]', params: { club: club.id } }),
        },
      ],
    },
    {
      title: tr('clubTools.visibilite'),
      cards: [
        {
          key: 'statistiques',
          title: tr('ja.statistiques'),
          description: tr('clubTools.remplissageJoueursFidelesEncaissements'),
          status: tools
            ? plural(tools.players, tr('clubTools.joueurCarnet'), tr('clubTools.joueursCarnet'))
            : '…',
          tone: 'plain',
          action: tr('clubTools.ouvrir'),
          onPress: go({ pathname: '/statistiques/[id]', params: { id: club.id } }),
        },
        {
          key: 'tv',
          title: tr('ja.ecransTv'),
          description: tr('clubTools.planningScoresSponsorsSur'),
          ...(!tools?.tv.pro
            ? {
                status: tr('ja.clubPro'),
                tone: 'called' as const,
                action: tr('clubTools.decouvrir'),
                locked: true,
              }
            : tools.tv.channels
              ? {
                  status: tr.n('ecrans.canal', tools.tv.channels),
                  tone: 'live' as const,
                  action: tr('clubTools.gerer'),
                }
              : {
                  status: tr('clubTools.configurer'),
                  tone: 'late' as const,
                  action: tr('clubTools.configurer2'),
                }),
          onPress: go({ pathname: '/ecrans/[id]', params: { id: club.id } }),
        },
      ],
    },
    {
      title: tr('clubTools.organisation'),
      cards: [
        ...(payments
          ? [
              {
                key: 'paiement',
                title: tr('ja.paiementLigne'),
                description: tr('clubTools.inscriptionsSeReglentLigne'),
                status: paymentsTag(payments).label,
                tone: paymentsTag(payments).tone,
                action: !payments.available
                  ? tr('ja.voir')
                  : payments.chargesEnabled
                    ? tr('ja.reglages')
                    : payments.connected
                      ? tr('ja.completer')
                      : tr('ja.connecterStripe'),
                onPress: () => setPaymentsOpen(true),
              },
            ]
          : []),
        {
          key: 'reseau',
          title: tr('ja.reseauClubs'),
          description: tr('clubTools.plusieursSitesSousMeme'),
          status: tools ? tr.n('ja.clubs', tools.sites) : '…',
          tone: 'plain',
          action: tools && tools.sites > 1 ? tr('clubTools.gerer') : tr('ja.ajouterSite'),
          onPress: go({ pathname: '/reseau/[club]', params: { club: club.id } }),
        },
      ],
    },
  ]

  return (
    <View style={styles.wrap}>
      {groups.map((g) => (
        <View key={g.title} style={styles.group}>
          <Text style={styles.groupTitle}>{g.title.toUpperCase()}</Text>
          <View style={styles.grid}>
            {g.cards.map((c) => (
              <Pressable
                key={c.key}
                accessibilityRole="link"
                accessibilityLabel={`${c.title} : ${c.status}. ${c.action}`}
                onPress={c.onPress}
                style={({ hovered, pressed }) => [
                  styles.card,
                  desktop ? styles.cardDesk : styles.cardPhone,
                  c.locked && styles.locked,
                  (hovered || pressed) && styles.cardHover,
                ]}
              >
                <Text style={[styles.title, !desktop && styles.titlePhone]}>{c.title}</Text>
                {desktop ? <Text style={styles.description}>{c.description}</Text> : null}
                <View style={styles.foot}>
                  <Tag label={c.status} tone={c.tone} />
                  {desktop ? <Text style={styles.action}>{c.action} →</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      {payments ? (
        <PaymentDialog
          open={paymentsOpen}
          onClose={() => setPaymentsOpen(false)}
          clubId={club.id}
          payments={payments}
          isAdmin={isAdmin}
          onChange={onPayments}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 20 },
  group: { gap: 10 },
  groupTitle: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: colors.grisTexte,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    gap: 10,
    padding: 16,
    borderWidth: rules.ligne,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
  },
  cardDesk: { flexBasis: 240, flexGrow: 1, minHeight: 150 },
  cardPhone: { flexBasis: '45%', flexGrow: 1, minHeight: 100, padding: 12 },
  cardHover: {
    shadowColor: colors.encre,
    shadowOffset: { width: 6, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  locked: { backgroundColor: '#ECE9E2' },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 28,
    color: colors.encre,
    textTransform: 'uppercase',
  },
  titlePhone: { fontSize: 21, lineHeight: 23 },
  description: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, color: '#333333' },
  foot: {
    marginTop: 'auto',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  action: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
})
