'use client'

import { colors, fonts } from '@padelja/design-system'
import { StyleSheet, View } from 'react-native'
import { Text, useT } from '@/i18n'
import { SectionTitle, Steps, site, useSiteWidth } from './Site'

/**
 * Section « Paiement » de la page Tarifs : en ligne (Stripe Connect), sur place, HelloAsso (bientôt).
 * Frais Stripe : grille publique pour une carte standard de l'EEE (1,5 % + 0,25 €), à revoir si elle change.
 * Exemple : part à 20 €, frais Padel JA payés par le joueur → 21 € débités ;
 * club = 21 − 1 (Padel JA) − (21 × 1,5 % + 0,25) ≈ 19,43 €.
 */
const WAYS: readonly PayWayProps[] = [
  {
    name: 'En ligne',
    by: 'Stripe',
    tag: 'Disponible',
    price: '1 €',
    unit: 'par joueur payé en ligne, à chaque fois. Le club l’ajoute au prix du joueur ou le prend sur sa recette',
    example: 'Part à 20 € : le joueur paie 21 €, le club reçoit ≈ 19,43 €',
    rows: [
      [
        'Paiement',
        'Chacun paie sa part par carte, ou un joueur règle pour les deux. La place est confirmée quand les deux parts sont payées.',
      ],
      [
        'Argent',
        'Versé directement sur le compte Stripe du club. Les frais bancaires de Stripe sont à sa charge.',
      ],
      [
        'Remboursement',
        "Depuis la caisse, en un geste, total ou partiel. Épreuve annulée ou place jamais obtenue : le joueur est remboursé d'office et Padel JA rend ses frais.",
      ],
    ],
    highlight: true,
  },
  {
    name: 'Sur place',
    by: 'Caisse du tournoi',
    tag: 'Disponible',
    price: '0 €',
    unit: 'de frais, ni pour le club ni pour le joueur',
    example: 'Espèces, carte au comptoir, chèque, virement ou offert',
    rows: [
      ['Paiement', 'Le JA note chaque part dans la caisse, avant le tournoi ou le jour J.'],
      [
        'Argent',
        'Encaissé par le club comme d’habitude. La caisse montre qui a payé et ce qu’il reste dû.',
      ],
      [
        'Remboursement',
        'Rendu de la main à la main, puis noté dans la caisse pour que les comptes tombent juste.',
      ],
    ],
  },
  {
    name: 'HelloAsso',
    by: 'Clubs associatifs',
    tag: 'Bientôt',
    price: '0 €',
    unit: 'de frais bancaires pour le club, HelloAsso se finançant par un don facultatif du joueur',
    rows: [
      [
        'Où on en est',
        'Le branchement est en préparation. En attendant, les inscriptions se paient en ligne avec Stripe ou sur place.',
      ],
    ],
    soon: true,
  },
]

const SHARES = [
  ['Chacun son lien', 'Chaque joueur reçoit un lien pour payer sa part, au tarif qui le concerne.'],
  [
    'Place confirmée',
    'Dès que les deux parts sont payées. Un joueur peut aussi régler pour les deux.',
  ],
  [
    'Relance du partenaire',
    'Une part manque au délai : le partenaire est relancé. Sinon la place est libérée et la part payée remboursée.',
  ],
] as const

/** Section complète : titre, les trois façons d'encaisser, « chacun sa part », note sur les frais. */
export function Payments() {
  return (
    <View>
      <SectionTitle kicker="Paiement des inscriptions" title="Le club encaisse, comme il veut" />
      <Text style={[site.p, styles.lead]}>
        Le club fixe ses prix, par joueur, avec ses tarifs réduits (membre du club, moins de 18
        ans). Pour chaque tournoi, il choisit comment les joueurs paient : en ligne, sur place, ou
        les deux.
      </Text>
      <View style={site.row}>
        {WAYS.map((w) => (
          <PayWay key={w.name} {...w} />
        ))}
      </View>
      <View style={styles.shares}>
        <Text style={[site.kicker, styles.sharesKicker]}>CHACUN SA PART</Text>
        <Steps items={SHARES} />
      </View>
      <Text style={styles.note}>
        Frais Stripe indicatifs pour une carte européenne standard, selon la grille publique de
        Stripe : ils varient selon la carte. Padel JA ne touche jamais l'argent des inscriptions.
        Chaque paiement apparaît dans la caisse du tournoi et le rapport mensuel du club.
      </Text>
    </View>
  )
}

type PayWayProps = {
  name: string
  by: string
  tag: string
  price: string
  unit: string
  example?: string
  rows: readonly (readonly [string, string])[]
  highlight?: boolean
  soon?: boolean
}

/** Carte d'un moyen d'encaissement : en-tête, prix, exemple chiffré, lignes Paiement / Argent / Remboursement. */
function PayWay({ name, by, tag, price, unit, example, rows, highlight, soon }: PayWayProps) {
  const t = useT()
  const { narrow } = useSiteWidth()
  const ink = soon ? colors.grisTexte : colors.encre
  return (
    <View
      style={[styles.card, highlight && styles.cardHighlight, soon && styles.cardSoon]}
      accessibilityLabel={soon ? t('{name}, bientôt disponible', { name: t(name) }) : undefined}
    >
      <View style={styles.head}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text style={[styles.name, { color: ink }]}>{name}</Text>
          <Text style={styles.by}>{by}</Text>
        </View>
        <PayTag label={tag} soon={soon} />
      </View>
      <View style={{ gap: 4 }}>
        <Text
          style={[
            styles.price,
            { color: highlight ? colors.piste : ink },
            narrow && styles.priceNarrow,
          ]}
        >
          {price}
        </Text>
        <Text style={[styles.unit, { color: ink }]}>{unit}</Text>
      </View>
      {example ? <Text style={styles.example}>{example}</Text> : null}
      {rows.map(([label, text]) => (
        <PayRow key={label} label={label} text={text} color={ink} />
      ))}
    </View>
  )
}

/** Pastille d'état : pleine (disponible) ou en pointillés (bientôt). */
function PayTag({ label, soon }: { label: string; soon?: boolean }) {
  const t = useT()
  return <Text style={[styles.tag, soon && styles.tagSoon]}>{t(label).toUpperCase()}</Text>
}

/** Ligne d'une carte : libellé en capitales, texte dessous, filet au-dessus. */
function PayRow({ label, text, color }: { label: string; text: string; color: string }) {
  const t = useT()
  return (
    <View style={styles.row}>
      <Text style={[site.kicker, { fontSize: 12 }]}>{t(label).toUpperCase()}</Text>
      <Text style={[site.p, { color }]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  lead: { marginTop: -12, marginBottom: 28 },
  card: {
    flex: 1,
    minWidth: 280,
    borderWidth: 3,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 24,
    gap: 16,
  },
  cardHighlight: { borderColor: colors.piste, boxShadow: `10px 10px 0 ${colors.piste}` },
  cardSoon: {
    borderStyle: 'dashed',
    borderColor: colors.grisClair,
    backgroundColor: colors.papier,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    textTransform: 'uppercase',
  },
  by: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  tag: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.blanc,
    backgroundColor: colors.encre,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagSoon: {
    color: colors.grisTexte,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.grisTexte,
  },
  price: { fontFamily: fonts.display, fontSize: 72, lineHeight: 76 },
  priceNarrow: { fontSize: 56, lineHeight: 60 },
  unit: { fontFamily: fonts.monoBold, fontSize: 14, lineHeight: 20 },
  example: {
    fontFamily: fonts.monoBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.encre,
    backgroundColor: colors.papier,
    borderLeftWidth: 4,
    borderColor: colors.piste,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  row: { borderTopWidth: 1.5, borderColor: colors.grisFond, paddingTop: 12, gap: 6 },
  shares: { marginTop: 48, gap: 16 },
  sharesKicker: { color: colors.encre },
  note: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.grisTexte,
    marginTop: 32,
    maxWidth: 900,
  },
})
