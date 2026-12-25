'use client'

import { colors, fonts } from '@padelja/design-system'
import type { Href } from 'expo-router'
import { Link, Unmatched, useLocalSearchParams } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { FEATURE_GROUPS, FEATURES, featureBySlug } from '@/components/features'
import {
  Faq,
  Hero,
  hover,
  Section,
  SectionTitle,
  SiteButton,
  SitePage,
  Steps,
  site,
} from '@/components/Site'
import { Text, useT } from '@/i18n'

/** Page d'une fonctionnalité (maquettes F1 à F14), adresse = slug pour le référencement. */
export default function FeaturePage() {
  const t = useT()
  const { feature } = useLocalSearchParams<{ feature: string }>()
  const f = featureBySlug(feature ?? '')
  if (!f) return <Unmatched />
  const group = FEATURE_GROUPS.find((g) => g.key === f.group)?.label ?? ''
  const siblings = FEATURES.filter((o) => o.group === f.group && o.slug !== f.slug)
  return (
    <SitePage page={`fonctionnalite-${f.slug}`} bleed title={f.title} description={f.lead}>
      <View style={styles.crumbs}>
        <Text style={styles.crumb}>
          <Link href="/" {...hover('u')}>
            Accueil
          </Link>{' '}
          ›{' '}
          <Link href="/fonctionnalites" {...hover('u')}>
            Fonctionnalités
          </Link>{' '}
          › {t(group)} › {t(f.title)}
        </Text>
      </View>
      <Hero kicker={t(group).toUpperCase()} title={f.h1} lead={f.lead} points={f.points}>
        <SiteButton
          label="Essayer gratuitement →"
          href="/connexion"
          event={`fonctionnalite-${f.slug}`}
        />
      </Hero>
      <Section tone="blanc">
        <SectionTitle kicker="Comment ça marche" title="En 3 étapes" />
        <Steps items={f.steps} />
      </Section>
      <Section>
        <SectionTitle kicker="Questions fréquentes" title={f.title} />
        <Faq items={f.faq} />
      </Section>
      <Section tone="blanc">
        <SectionTitle kicker="À voir aussi" title={group} />
        <View style={site.actions}>
          {siblings.map((o) => (
            <Link
              key={o.slug}
              href={`/${o.slug}` as Href}
              style={styles.sibling}
              {...hover('chip')}
            >
              {t(o.title)} →
            </Link>
          ))}
        </View>
      </Section>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  crumbs: { paddingHorizontal: 56, paddingVertical: 14, backgroundColor: colors.papier },
  crumb: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.grisTexte },
  sibling: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.encre,
    textTransform: 'uppercase',
    borderWidth: 2,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
})
