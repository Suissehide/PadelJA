'use client'

import {
  Hero,
  Pricing,
  Section,
  SectionTitle,
  SiteButton,
  SitePage,
  Steps,
} from '@/components/Site'
import { TvCard } from '@/components/TvCard'

const GAINS = [
  ['Inscriptions en ligne', "Licences vérifiées, liste d'attente automatique."],
  ['Paiement direct', "L'argent arrive sur le compte du club."],
  ['TV à tes couleurs', 'Ton logo, tes couleurs, tes sponsors.'],
] as const

/** Page Clubs et tarifs (maquette S3). */
export default function ClubsPage() {
  return (
    <SitePage
      page="clubs"
      bleed
      title="Pour les clubs de padel"
      description="Inscriptions et paiements en ligne, écran TV à tes couleurs et page publique pour les tournois de padel de ton club. Zéro commission pour le club."
    >
      <Hero
        kicker="POUR LES CLUBS"
        title="Des tournois pleins, à tes couleurs"
        points={[
          'Inscriptions et paiement en ligne',
          'Écran TV avec ton logo',
          'Zéro commission pour le club',
        ]}
        aside={<TvCard />}
      >
        <SiteButton label="Inscrire mon club →" href="/connexion" event="club" />
      </Hero>
      <Section tone="blanc">
        <SectionTitle kicker="Ce que gagne le club" title="Moins d'appels, plus de paires" />
        <Steps items={GAINS} />
      </Section>
      <Section>
        <SectionTitle kicker="Tarifs" title="Gratuit le jour J" />
        <Pricing />
      </Section>
    </SitePage>
  )
}
