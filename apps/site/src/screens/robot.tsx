'use client'

import { Text } from 'react-native'
import { SitePage, site } from '@/components/Site'

/** Page du robot PadelJA-Bot (PJA-84), citée dans son user-agent : ce qu'il lit et comment l'arrêter. */
export default function RobotPage() {
  return (
    <SitePage
      page="robot"
      title="PadelJA-Bot"
      description="Ce que lit le robot de Padel JA sur Ten'Up, à quelle fréquence, et comment demander son arrêt."
    >
      <Text style={site.h1}>PadelJA-Bot</Text>
      <Text style={site.p}>
        PadelJA-Bot lit le calendrier public des tournois de padel sur Ten'Up pour aider les
        juges-arbitres à préparer leur tournoi. Il s'identifie par le user-agent « PadelJA-Bot/1.0
        (+https://padelja.qwetle.fr/robot; crawler@padelja.qwetle.fr) ».
      </Text>
      <Text style={site.h2}>Ce qu'il lit</Text>
      <Text style={site.p}>
        Uniquement des pages publiques : le plan du site des clubs, la page « tournois » de chaque
        club et les fiches des tournois. Il garde la date, le club, la ville, les épreuves, la
        catégorie et la limite d'inscription. Il ne lit ni la recherche, ni les profils, ni les
        inscriptions, ni l'API, et ne conserve aucune donnée de joueur ou d'arbitre.
      </Text>
      <Text style={site.h2}>À quel rythme</Text>
      <Text style={site.p}>
        Une fois par nuit, une requête toutes les 5 secondes au plus. Il relit le robots.txt à
        chaque passage et le respecte, et ne retélécharge pas une page qui n'a pas changé.
      </Text>
      <Text style={site.h2}>Demander l'arrêt</Text>
      <Text style={site.p}>
        Écrivez à crawler@padelja.qwetle.fr : le robot est arrêté dès réception de la demande. Vous
        pouvez aussi l'exclure dans votre robots.txt avec « User-agent: PadelJA-Bot » et « Disallow:
        / ».
      </Text>
    </SitePage>
  )
}
