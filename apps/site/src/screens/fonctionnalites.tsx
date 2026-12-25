'use client'

import { colors, fonts } from '@padelja/design-system'
import type { Href } from 'expo-router'
import { Link } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { FEATURE_GROUPS, FEATURES } from '@/components/features'
import { Hero, hover, Section, SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'

/** Toutes les fonctionnalités, par moment du tournoi (maquette F0). */
export default function FeaturesHub() {
  const t = useT()
  return (
    <SitePage
      page="fonctionnalites"
      bleed
      title="Fonctionnalités"
      description="Inscriptions en ligne, MOJA, tirage, planning des pistes, scores, TV, convocations, hors ligne, page club, marque blanche, sponsors et rapport du JA."
    >
      <Hero
        dark
        title="Toutes les fonctionnalités"
        points={[
          'Avant, pendant et après le tournoi',
          'Pour le JA, le club et les joueurs',
          'Compatible MOJA, règles FFT',
        ]}
      />
      {FEATURE_GROUPS.map((g, i) => {
        const items = FEATURES.filter((f) => f.group === g.key)
        return (
          <Section key={g.key} tone={i % 2 ? 'papier' : 'blanc'}>
            <Text style={styles.group}>
              {g.label} <Text style={styles.count}>{items.length}</Text>
            </Text>
            <View style={site.row}>
              {items.map((f) => (
                <Link
                  key={f.slug}
                  href={`/${f.slug}` as Href}
                  style={styles.card}
                  {...hover('card')}
                >
                  <Text style={styles.title}>{t(f.title)} →</Text>
                  {'\n'}
                  <Text style={site.p}>{f.summary}</Text>
                </Link>
              ))}
            </View>
          </Section>
        )
      })}
    </SitePage>
  )
}

const styles = StyleSheet.create({
  group: {
    fontFamily: fonts.display,
    fontSize: 48,
    color: colors.encre,
    textTransform: 'uppercase',
    marginBottom: 24,
  },
  count: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.grisTexte },
  card: {
    flex: 1,
    minWidth: 260,
    borderTopWidth: 4,
    borderColor: colors.encre,
    paddingTop: 14,
    gap: 8,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 34,
    color: colors.encre,
    textTransform: 'uppercase',
  },
})
