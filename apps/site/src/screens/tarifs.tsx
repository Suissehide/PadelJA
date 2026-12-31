'use client'

import { Payments } from '@/components/Payments'
import { Faq, Pricing, Section, SectionTitle, SitePage } from '@/components/Site'

const QUESTIONS = [
  [
    'Le jour J est vraiment gratuit ?',
    'Oui : import MOJA, planning, scores, page publique, convocations et mode TV.',
  ],
  [
    'Qui paie le 1 € par joueur ?',
    'Il est prélevé sur chaque part payée en ligne. Le club choisit seulement où : ajouté au prix (le joueur paie 21 € pour une part à 20 €) ou pris sur sa recette. Rien sur les paiements sur place.',
  ],
  [
    'Qui encaisse les inscriptions ?',
    "Le club, directement sur son compte Stripe. Padel JA ne touche jamais l'argent des inscriptions.",
  ],
  [
    'Je suis juge-arbitre et le club n’est pas sur Padel JA ?',
    'Tu fais ton tournoi sans lui, gratuitement : import, tableaux, planning, convocations, mode TV et page publique. Seul le paiement en ligne demande un club inscrit. S’il arrive plus tard, il récupère ses tournois.',
  ],
  [
    'Et HelloAsso ?',
    'C’est prévu pour les clubs associatifs, mais pas encore disponible. En attendant : Stripe ou paiement sur place.',
  ],
] as const

export default function PricingPage() {
  return (
    <SitePage
      page="tarifs"
      bleed
      title="Tarifs"
      description="Le jour J est gratuit. Padel JA se rémunère uniquement sur les inscriptions payées en ligne, et l'abonnement Club Pro est facultatif."
    >
      <Section>
        <SectionTitle kicker="Tarifs" title="Simple. Gratuit le jour J." />
        <Pricing />
      </Section>
      <Section tone="blanc">
        <Payments />
      </Section>
      <Section>
        <SectionTitle kicker="Questions fréquentes" title="Tarifs" />
        <Faq items={QUESTIONS} />
      </Section>
    </SitePage>
  )
}
