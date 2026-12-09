import { Button } from '@padelja/design-system'
import { Text, View } from 'react-native'
import { cta, SitePage, site } from '@/components/Site'

const STEPS = [
  [
    '1. Import',
    "Le fichier MOJA ou l'inscription en ligne : paires, classements et têtes de série, contrôlés selon les règles FFT de la saison.",
  ],
  [
    '2. Formule',
    "Pour tes paires, tes pistes et ta journée, Padel JA propose les formules qui tiennent (tableau, poules, TMC) avec l'heure de fin estimée.",
  ],
  [
    '3. Planning',
    'Grille pistes × heures, repos FFT vérifiés, convocations par e-mail, SMS ou WhatsApp.',
  ],
  [
    '4. Jour J',
    'Pointage, lancement des matchs, scores (même hors ligne et par QR pour les joueurs), retards absorbés, mode TV.',
  ],
  [
    '5. Clôture',
    'Classement final et points FFT, export MOJA, rapport du JA et note de frais en PDF.',
  ],
] as const

export default function JapPage() {
  return (
    <SitePage
      page="jap"
      title="Pour les juges-arbitres de padel"
      description="De l'import MOJA à l'export du classement : formule conseillée, planning des pistes, convocations, scores hors ligne, rapport du JA. Gratuit pour le JAP."
    >
      <Text style={site.kicker}>POUR LES JAP</Text>
      <Text style={site.h1}>Moins de ressaisie, plus de terrain.</Text>
      <Text style={site.p}>
        Padel JA est fait pour le juge-arbitre principal : tout ce que tu fais à la main ou sur un
        tableur le jour du tournoi, en respectant les règles FFT de la saison. Le JAP n'est jamais
        facturé.
      </Text>
      <View style={site.row}>
        {STEPS.map(([title, text]) => (
          <View key={title} style={site.card}>
            <Text style={site.h2}>{title}</Text>
            <Text style={site.p}>{text}</Text>
          </View>
        ))}
      </View>
      <View style={site.actions}>
        <Button label="Créer mon compte JAP" arrow onPress={() => cta('jap', '/connexion')} />
      </View>
    </SitePage>
  )
}
