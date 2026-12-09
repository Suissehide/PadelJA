import { Button } from '@padelja/design-system'
import { Text, View } from 'react-native'
import { cta, SitePage, site } from '@/components/Site'

const POINTS = [
  [
    'Inscriptions en ligne',
    "Paiement encaissé directement par le club (Stripe), liste d'attente, remboursements selon ta politique.",
  ],
  [
    'Caisse sur place',
    'Espèces, CB, chèque ou virement en un geste au pointage, récapitulatif pour le trésorier.',
  ],
  ['Écran TV', 'Ordre de jeu, pistes et résultats en direct sur la télé du club.'],
  [
    'Page publique',
    'Tableaux, horaires et résultats pour les joueurs, sans application à installer.',
  ],
] as const

export default function ClubsPage() {
  return (
    <SitePage
      page="clubs"
      title="Pour les clubs de padel"
      description="Inscriptions et paiements en ligne, caisse sur place, écran TV et page publique pour les tournois de padel de ton club."
    >
      <Text style={site.kicker}>POUR LES CLUBS</Text>
      <Text style={site.h1}>Des tournois qui remplissent, des joueurs informés.</Text>
      <View style={site.row}>
        {POINTS.map(([title, text]) => (
          <View key={title} style={site.card}>
            <Text style={site.h2}>{title}</Text>
            <Text style={site.p}>{text}</Text>
          </View>
        ))}
      </View>
      <View style={site.actions}>
        <Button label="Créer l'espace du club" arrow onPress={() => cta('club', '/connexion')} />
      </View>
    </SitePage>
  )
}
