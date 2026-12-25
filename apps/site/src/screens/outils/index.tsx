'use client'

import { Link } from 'expo-router'
import { View } from 'react-native'
import { hover, SitePage, site } from '@/components/Site'
import { Text } from '@/i18n'

export default function ToolsPage() {
  return (
    <SitePage
      page="outils"
      title="Outils gratuits pour le padel FFT"
      description="Calculateur de tableau, barème de points, tableaux vierges, note de frais, compteur de score et générateur americano, gratuits et sans compte."
    >
      <Text style={site.kicker}>OUTILS GRATUITS · SANS COMPTE</Text>
      <Text style={site.h1}>Outils gratuits</Text>
      <View style={site.row}>
        <View style={site.card}>
          <Link href="/outils/tableau" style={site.h2} {...hover('u')}>
            Calculateur de tableau →
          </Link>
          <Text style={site.p}>
            Paires, pistes, horaires : la formule FFT qui tient dans la journée.
          </Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/bareme" style={site.h2} {...hover('u')}>
            Barème de points FFT →
          </Link>
          <Text style={site.p}>
            Les points de chaque place selon la catégorie et le nombre de paires.
          </Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/simulateurs" style={site.h2} {...hover('u')}>
            Simulateurs de points →
          </Link>
          <Text style={site.p}>
            Catégories accessibles selon votre classement, résultat qu'il vous faut pour progresser.
          </Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/tableaux-vierges" style={site.h2} {...hover('u')}>
            Tableaux vierges →
          </Link>
          <Text style={site.p}>TDL et TMC de 4 à 48 paires, en PDF A4.</Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/note-de-frais" style={site.h2} {...hover('u')}>
            Note de frais du JA →
          </Link>
          <Text style={site.p}>Indemnités, kilomètres, repas : le PDF prêt à signer.</Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/score" style={site.h2} {...hover('u')}>
            Compteur de score →
          </Link>
          <Text style={site.p}>Sur téléphone, avec point décisif et super jeu décisif.</Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/americano" style={site.h2} {...hover('u')}>
            Americano, mexicano →
          </Link>
          <Text style={site.p}>Rotations, scores et classement pour une soirée au club.</Text>
        </View>
      </View>
    </SitePage>
  )
}
