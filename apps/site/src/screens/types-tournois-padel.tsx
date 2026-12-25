'use client'

import { colors, fonts } from '@padelja/design-system'
import { StyleSheet, View } from 'react-native'
import { Hero, Section, SectionTitle, SitePage, site } from '@/components/Site'
import { Text } from '@/i18n'

const CATEGORIES = [
  ['P25', 'Découverte, ouvert à tous'],
  ['P50', 'Premiers tournois'],
  ['P100', 'Le plus courant'],
  ['P250', 'Joueurs confirmés'],
  ['P500', 'Bon niveau régional'],
  ['P1000', 'Haut niveau'],
  ['P2000', 'Élite nationale'],
] as const

const FORMATS = [
  ['Poules', 'Chaque paire joue contre toutes les autres de sa poule.'],
  ['Élimination directe', 'Un match perdu, on sort.'],
  ['Poules puis tableau', 'Les premiers de poule vont au tableau final.'],
  ['Consolante', 'Un second tableau pour les perdants du premier tour.'],
  ['Americano', 'Partenaires qui tournent, classement individuel.'],
  ['Mexicano', 'Les paires se forment selon le classement du moment.'],
] as const

/** Types de tournois : catégories FFT et formats (maquette R2). */
export default function TournamentTypesPage() {
  return (
    <SitePage
      page="types-tournois"
      bleed
      title="Les types de tournois de padel"
      description="Catégories FFT de P25 à P2000 et formats de jeu (poules, élimination directe, consolante, americano, mexicano) en un coup d'œil."
    >
      <Hero
        kicker="RESSOURCE"
        title="Les types de tournois de padel"
        lead="Catégories FFT et formats de jeu, en un coup d'œil."
      />
      <Section tone="blanc">
        <SectionTitle kicker="Catégories FFT" title="Le chiffre, ce sont les points du vainqueur" />
        <View style={site.row}>
          {CATEGORIES.map(([cat, text]) => (
            <View key={cat} style={styles.cat}>
              <Text style={styles.catName}>{cat}</Text>
              <Text style={site.p}>{text}</Text>
            </View>
          ))}
        </View>
      </Section>
      <Section>
        <SectionTitle kicker="Formats" title="Comment se jouent les matchs" />
        <View style={site.row}>
          {FORMATS.map(([name, text]) => (
            <View key={name} style={site.card}>
              <Text style={styles.h3}>{name}</Text>
              <Text style={site.p}>{text}</Text>
            </View>
          ))}
        </View>
      </Section>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  cat: { minWidth: 160, flex: 1, borderWidth: 2, borderColor: colors.encre, padding: 16, gap: 6 },
  catName: { fontFamily: fonts.display, fontSize: 44, color: colors.piste },
  h3: { fontFamily: fonts.display, fontSize: 26, color: colors.encre, textTransform: 'uppercase' },
})
