import { Button } from '@padelja/design-system'
import { Text, View } from 'react-native'
import { cta, SitePage, site } from '@/components/Site'

// Grille en vigueur (Notion « Modèle de revenus », hypothèses PDEC-3), à valider avant mise en ligne
const OFFERS = [
  [
    'Gratuit',
    '0 €',
    'Import et export MOJA, tableaux et poules, planning, scores, page publique, convocations e-mail et WhatsApp, mode TV.',
  ],
  [
    'Inscriptions en ligne',
    '1 € par paire payée',
    "Paiement encaissé par le club, contrôles, liste d'attente, remboursements. Frais affichés au joueur ou absorbés par le club, plus les frais Stripe.",
  ],
  [
    'Club Pro',
    '29 € HT / mois',
    'TV avec sponsors et couleurs du club, SMS inclus, statistiques, widget pour le site du club, support prioritaire.',
  ],
] as const

export default function PricingPage() {
  return (
    <SitePage
      page="tarifs"
      title="Tarifs"
      description="Le jour J est gratuit. Padel JA se rémunère uniquement sur les inscriptions payées en ligne, et l'abonnement Club Pro est facultatif."
    >
      <Text style={site.kicker}>TARIFS</Text>
      <Text style={site.h1}>Gratuit le jour J.</Text>
      <View style={site.row}>
        {OFFERS.map(([name, price, text]) => (
          <View key={name} style={site.card}>
            <Text style={site.h2}>{name}</Text>
            <Text style={site.h1}>{price}</Text>
            <Text style={site.p}>{text}</Text>
          </View>
        ))}
      </View>
      <View style={site.actions}>
        <Button label="Commencer gratuitement" arrow onPress={() => cta('tarifs', '/connexion')} />
      </View>
    </SitePage>
  )
}
