import { colors, Dialog, fonts, rules } from '@padelja/design-system'
import type { ClubPayments, MyClub, ClubTools as Tools } from '@padelja/shared'
import { type Href, router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Tag } from '@/components/Desk'
import { PaymentSettings } from '@/components/PaymentSettings'
import { api } from '@/lib/api'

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
  onError,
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
      title: 'Compétitions et animations',
      cards: [
        {
          key: 'ligues',
          title: 'Ligues',
          description:
            'Championnat interne sur plusieurs semaines, classement à jour après chaque match.',
          ...(leagues?.running
            ? { status: `${leagues.running} en cours`, tone: 'live' as const, action: 'Ouvrir' }
            : leagues?.total
              ? {
                  status: plural(leagues.total, 'terminée', 'terminées'),
                  tone: 'plain' as const,
                  action: 'Ouvrir',
                }
              : { status: 'Aucune ligue', tone: 'plain' as const, action: 'Créer' }),
          onPress: go({ pathname: '/ligues/[club]', params: { club: club.id } }),
        },
        {
          key: 'circuits',
          title: 'Circuits',
          description: 'Étapes dans plusieurs clubs, un classement commun.',
          ...(tools?.circuits
            ? {
                status: plural(tools.circuits, 'circuit', 'circuits'),
                tone: 'plain' as const,
                action: 'Ouvrir',
              }
            : { status: 'Aucun circuit', tone: 'plain' as const, action: 'Créer' }),
          onPress: go({ pathname: '/circuits/[club]', params: { club: club.id } }),
        },
        {
          key: 'animations',
          title: 'Animations',
          description: 'Americano, mexicano, montante : lancées en deux clics.',
          ...(tools?.animations.lastOn
            ? {
                status: `Dernière le ${dayMonth(tools.animations.lastOn)}`,
                tone: 'plain' as const,
                action: 'Ouvrir',
              }
            : { status: 'Jamais lancée', tone: 'plain' as const, action: 'Lancer' }),
          onPress: go({ pathname: '/animations/[club]', params: { club: club.id } }),
        },
      ],
    },
    {
      title: 'Visibilité',
      cards: [
        {
          key: 'statistiques',
          title: 'Statistiques',
          description: 'Remplissage, joueurs fidèles, encaissements et bilan mensuel.',
          status: tools ? plural(tools.players, 'joueur au carnet', 'joueurs au carnet') : '…',
          tone: 'plain',
          action: 'Ouvrir',
          onPress: go({ pathname: '/statistiques/[id]', params: { id: club.id } }),
        },
        {
          key: 'tv',
          title: 'Écrans TV',
          description: 'Planning, scores et sponsors sur les écrans du club.',
          ...(!tools?.tv.pro
            ? { status: 'Club Pro', tone: 'called' as const, action: 'Découvrir', locked: true }
            : tools.tv.channels
              ? {
                  status: plural(tools.tv.channels, 'canal', 'canaux'),
                  tone: 'live' as const,
                  action: 'Gérer',
                }
              : { status: 'À configurer', tone: 'late' as const, action: 'Configurer' }),
          onPress: go({ pathname: '/ecrans/[id]', params: { id: club.id } }),
        },
      ],
    },
    {
      title: 'Organisation',
      cards: [
        ...(payments
          ? [
              {
                key: 'paiement',
                title: 'Paiement en ligne',
                description:
                  'Les inscriptions se règlent en ligne et arrivent sur le compte du club.',
                ...(!payments.available
                  ? { status: 'Pas encore ouvert', tone: 'plain' as const, action: 'Voir' }
                  : payments.chargesEnabled
                    ? { status: 'Stripe actif', tone: 'live' as const, action: 'Réglages' }
                    : payments.connected
                      ? { status: 'À compléter', tone: 'late' as const, action: 'Compléter' }
                      : {
                          status: 'À connecter',
                          tone: 'late' as const,
                          action: 'Connecter Stripe',
                        }),
                onPress: () => setPaymentsOpen(true),
              },
            ]
          : []),
        {
          key: 'reseau',
          title: 'Réseau de clubs',
          description: 'Plusieurs sites sous un même compte, joueurs et circuits partagés.',
          status: tools ? plural(tools.sites, 'club', 'clubs') : '…',
          tone: 'plain',
          action: tools && tools.sites > 1 ? 'Gérer' : 'Ajouter un site',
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
        <Dialog
          open={paymentsOpen}
          title="Paiement en ligne"
          onClose={() => setPaymentsOpen(false)}
          width={760}
        >
          <PaymentSettings
            clubId={club.id}
            payments={payments}
            isAdmin={isAdmin}
            onChange={onPayments}
            onError={onError}
          />
        </Dialog>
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
