'use client'

import { colors, fonts } from '@padelja/design-system'
import type { Href } from 'expo-router'
import { Link } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { featureBySlug } from '@/components/features'
import { Hero, hover, Section, SiteButton, SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'

const STEPS = [
  [
    'Choisir la date et la catégorie',
    'Choisis une date sans tournoi voisin dans la même catégorie. La catégorie (P25 à P2000) dépend du niveau visé et du nombre de points distribués.',
    'simulation-tournoi-padel',
  ],
  [
    'Homologuer le tournoi',
    'Le tournoi doit être homologué par la FFT avec un juge-arbitre de padel diplômé. Prévois-le plusieurs semaines à l’avance.',
    null,
  ],
  [
    'Ouvrir les inscriptions',
    'Annonce le prix, le nombre de places et la date limite. Avec les inscriptions en ligne, les licences sont vérifiées automatiquement.',
    'inscription-tournoi-padel-en-ligne',
  ],
  [
    'Choisir le format',
    'Poules puis tableau, élimination directe ou consolante : tout dépend du nombre de paires, de pistes et du temps disponible.',
    'simulation-tournoi-padel',
  ],
  [
    'Préparer le planning',
    'Compte la durée moyenne d’un match selon le format, ajoute une marge, et vérifie le repos entre deux matchs d’une même paire.',
    'planning-tournoi-padel',
  ],
  [
    'Le jour J',
    'Pointage, appels, scores : garde la table de marque légère et préviens les joueurs sur leur téléphone.',
    'saisie-score-direct-padel',
  ],
  [
    'Après le tournoi',
    'Saisis les résultats dans MOJA, envoie le rapport et partage le podium.',
    'rapport-juge-arbitre-padel',
  ],
] as const

/** Guide « organiser un tournoi de padel » (maquette R1). */
export default function GuidePage() {
  const t = useT()
  return (
    <SitePage
      page="guide"
      bleed
      title="Organiser un tournoi de padel, étape par étape"
      description="Date et catégorie, homologation FFT, inscriptions, format, planning, jour J et après : le guide pour organiser un tournoi de padel."
    >
      <Hero
        kicker="GUIDE · 7 MIN DE LECTURE"
        title="Organiser un tournoi de padel, étape par étape"
      >
        <View style={{ gap: 6 }}>
          {STEPS.map(([title], i) => (
            <Text key={title} style={site.p}>{`${i + 1}. ${t(title)}`}</Text>
          ))}
        </View>
        <SiteButton label="Créer un tournoi →" href="/connexion" event="guide" />
      </Hero>
      {STEPS.map(([title, text, slug], i) => {
        const f = slug ? featureBySlug(slug) : null
        return (
          <Section key={title} tone={i % 2 ? 'papier' : 'blanc'}>
            <Text style={site.kicker}>{t('ÉTAPE {i}', { i: i + 1 })}</Text>
            <Text style={styles.h2} accessibilityRole="header">
              {title}
            </Text>
            <Text style={site.p}>{text}</Text>
            {f ? (
              <Link href={`/${f.slug}` as Href} style={styles.link} {...hover('u')}>
                {t('Voir la fonctionnalité → {title}', { title: t(f.title) })}
              </Link>
            ) : null}
          </Section>
        )
      })}
    </SitePage>
  )
}

const styles = StyleSheet.create({
  h2: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 46,
    color: colors.encre,
    textTransform: 'uppercase',
    marginVertical: 12,
  },
  link: { fontFamily: fonts.monoBold, fontSize: 15, color: colors.pisteHover, marginTop: 14 },
})
