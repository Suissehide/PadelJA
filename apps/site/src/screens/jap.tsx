'use client'

import { colors } from '@padelja/design-system'
import { View } from 'react-native'
import { Hero, Section, SectionTitle, SiteButton, SitePage, Steps, site } from '@/components/Site'
import { Text } from '@/i18n'

const DAY = ['Import MOJA', 'Tirage', 'Planning', 'Convocations', 'Jour J', 'Export MOJA'].map(
  (t) => [t] as const,
)

const DECIDE = [
  ['Appels en un geste', 'Une piste se libère, le match suivant est proposé.'],
  ['Retards gérés', 'Le planning se recale, les paires sont prévenues.'],
  ['Scores validés', 'Saisis par toi, tes adjoints ou les joueurs.'],
  ['Sans réseau', 'Tout part dès que le réseau revient.'],
] as const

/** Page Juges-arbitres (maquette S2). */
export default function JapPage() {
  return (
    <SitePage
      page="jap"
      bleed
      title="Pour les juges-arbitres de padel"
      description="De l'import MOJA à l'export du classement : formule conseillée, planning des pistes, convocations, scores hors ligne, rapport du JA. Gratuit pour le JAP."
    >
      <Hero
        kicker="POUR LES JUGES-ARBITRES"
        title="Toute la table de marque dans ton téléphone"
        points={[
          'Règles FFT intégrées',
          'Planning qui se recale tout seul',
          'Gratuit le jour J, le JAP ne paie jamais',
        ]}
        aside={<ScoreCard />}
      >
        <SiteButton label="Créer mon premier tournoi →" href="/connexion" event="jap" />
      </Hero>
      <Section tone="blanc">
        <SectionTitle kicker="Ta journée" title="6 étapes, de l'import au classement" />
        <Steps items={DAY} />
      </Section>
      <Section tone="piste">
        <SectionTitle
          kicker="Le jour J"
          title="Tu décides, l'app fait le reste"
          color={colors.blanc}
        />
        <Steps items={DECIDE} color={colors.blanc} />
      </Section>
    </SitePage>
  )
}

function ScoreCard() {
  return (
    <View
      style={{
        width: 340,
        borderWidth: 3,
        borderColor: colors.encre,
        backgroundColor: colors.blanc,
      }}
    >
      <View style={{ backgroundColor: colors.encre, padding: 14 }}>
        <Text style={[site.kicker, { color: colors.blanc }]}>P2 · P100 M · POULE C · SET 3</Text>
      </View>
      {(
        [
          ['ROUX / LAMBERT', '5'],
          ['FAURE / GIRARD', '4'],
        ] as const
      ).map(([team, games]) => (
        <View
          key={team}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            padding: 16,
            borderBottomWidth: 1.5,
          }}
        >
          <Text style={site.h2}>{team}</Text>
          <Text style={[site.h1, { color: colors.piste }]}>{games}</Text>
        </View>
      ))}
      <Text style={[site.p, { padding: 16 }]}>Set 1 6-4 · Set 2 3-6</Text>
    </View>
  )
}
