import { Text, View } from 'react-native'
import { SitePage, site } from '@/components/Site'

const FAQ = [
  [
    'Padel JA remplace-t-il MOJA ?',
    "Non. MOJA reste l'outil officiel de la FFT : Padel JA importe ses fichiers et y renvoie le classement final, sans ressaisie.",
  ],
  [
    'Les règles FFT sont-elles à jour ?',
    'Les formats de match, temps de repos, minimums de matchs et barèmes de points suivent la saison en cours. Un tournoi garde les règles de la saison où il a été créé.',
  ],
  [
    'Et sans réseau au club ?',
    'Les scores et les pointages se saisissent hors ligne et se synchronisent dès que le réseau revient.',
  ],
  [
    'Les joueurs doivent-ils installer une application ?',
    "Non. Convocations, horaires, tableaux et résultats sont sur une page web ; l'application permet seulement d'être prévenu à l'appel du match.",
  ],
  [
    'Qui encaisse les inscriptions ?',
    "Le club, directement sur son compte Stripe. Padel JA ne touche jamais l'argent des inscriptions.",
  ],
  [
    'Et les données des joueurs ?',
    "Hébergées en France, anonymisées 24 mois après le tournoi (seuls les résultats restent, sans nom). Un joueur peut s'opposer à l'affichage public de son nom.",
  ],
] as const

export default function FaqPage() {
  return (
    <SitePage
      page="faq"
      title="Questions fréquentes"
      description="MOJA, règles FFT, réseau au club, applications, paiements et données des joueurs : les réponses aux questions des JAP et des clubs."
    >
      <Text style={site.kicker}>FAQ</Text>
      <Text style={site.h1}>Questions fréquentes</Text>
      {FAQ.map(([q, a]) => (
        <View key={q} style={site.card}>
          <Text style={site.h2}>{q}</Text>
          <Text style={site.p}>{a}</Text>
        </View>
      ))}
    </SitePage>
  )
}
