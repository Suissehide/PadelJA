'use client'

import {
  Bullets,
  Hero,
  Section,
  SectionTitle,
  SiteButton,
  SitePage,
  Steps,
} from '@/components/Site'
import { TvCard } from '@/components/TvCard'

const CONTACT = 'mailto:contact@padelja.qwetle.fr?subject=Tournoi%20de%20padel%20entreprise'

/** Page Entreprises et CSE (maquette P1). */
export default function CompanyPage() {
  return (
    <SitePage
      page="entreprise"
      bleed
      title="Tournoi de padel entreprise et CSE"
      description="Un tournoi de padel clé en main pour vos équipes : inscriptions des salariés en ligne, formats amicaux, classement et podium en direct."
    >
      <Hero
        kicker="ENTREPRISES ET CSE"
        title="Un tournoi de padel pour vos équipes"
        points={[
          'Inscriptions des salariés en ligne',
          'Formats amicaux : americano, poules',
          'Classement et podium en direct',
        ]}
        aside={<TvCard />}
      >
        <SiteButton label="Demander un devis →" href={CONTACT as never} event="entreprise" />
      </Hero>
      <Section tone="blanc">
        <SectionTitle kicker="Comment ça se passe" title="Clé en main, en 3 étapes" />
        <Steps
          items={[
            ['Vous choisissez la date', 'Avec un club partenaire.'],
            ['Vos équipes s’inscrivent', 'Un lien interne suffit.'],
            ['Le jour J, tout roule', 'Scores, TV, podium.'],
          ]}
        />
      </Section>
      <Section>
        <SectionTitle kicker="Demande de devis" title="Parlons de votre événement" />
        <Bullets
          items={[
            'Réponse sous 48 h',
            'Club, matériel et arbitrage possibles',
            'Facture au nom de l’entreprise ou du CSE',
          ]}
        />
        <SiteButton label="Envoyer la demande →" href={CONTACT as never} tone="encre" />
      </Section>
    </SitePage>
  )
}
