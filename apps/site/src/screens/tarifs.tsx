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
    'Le joueur, ou le club s’il préfère l’absorber. Il ne s’applique qu’aux inscriptions payées en ligne.',
  ],
  [
    'Qui encaisse les inscriptions ?',
    "Le club, directement sur son compte Stripe. Padel JA ne touche jamais l'argent des inscriptions.",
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
