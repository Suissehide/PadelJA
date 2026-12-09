import { Link } from 'expo-router'
import { Text, View } from 'react-native'
import { SitePage, site } from '@/components/Site'

export default function ToolsPage() {
  return (
    <SitePage
      page="outils"
      title="Outils gratuits pour le padel FFT"
      description="Calculateur de tableau et barème de points FFT, gratuits et sans compte, avec les règles de la saison en cours."
    >
      <Text style={site.kicker}>OUTILS GRATUITS · SANS COMPTE</Text>
      <Text style={site.h1}>Outils gratuits</Text>
      <View style={site.row}>
        <View style={site.card}>
          <Link href="/outils/tableau" style={site.h2}>
            Calculateur de tableau →
          </Link>
          <Text style={site.p}>
            Paires, pistes, horaires : la formule FFT qui tient dans la journée.
          </Text>
        </View>
        <View style={site.card}>
          <Link href="/outils/bareme" style={site.h2}>
            Barème de points FFT →
          </Link>
          <Text style={site.p}>
            Les points de chaque place selon la catégorie et le nombre de paires.
          </Text>
        </View>
      </View>
    </SitePage>
  )
}
