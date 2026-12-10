'use client'

import { Text } from 'react-native'
import { SitePage, site } from '@/components/Site'

// ponytail: textes juridiques à fournir (PJA-51, tâche business) ; cette page en garde la place
export default function LegalPage() {
  return (
    <SitePage
      page="mentions"
      title="Mentions légales et confidentialité"
      description="Éditeur, hébergement et traitement des données personnelles de Padel JA."
    >
      <Text style={site.h1}>Mentions légales</Text>
      <Text style={site.p}>Éditeur, hébergeur et contact : textes en cours de rédaction.</Text>
      <Text style={site.h2}>Confidentialité</Text>
      <Text style={site.p}>
        Padel JA traite les données des joueurs pour le compte des clubs organisateurs : nom,
        licence, classement et contact, pour l'organisation du tournoi. Elles sont anonymisées 24
        mois après le tournoi : les résultats restent, sans nom, licence ni contact. La mesure
        d'audience (Umami) ne dépose aucun cookie.
      </Text>
    </SitePage>
  )
}
