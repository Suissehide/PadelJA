'use client'

import { Items, LegalLink, LegalPage, LegalSection, P, ToFill } from '@/components/Legal'

export default function MentionsLegalesPage() {
  return (
    <LegalPage
      page="mentions"
      title="Mentions légales"
      description="Éditeur, directeur de la publication et hébergeur de Padel JA."
    >
      <LegalSection title="Éditeur">
        <P>Le site padelja.qwetle.fr, l'app web et les applications Padel JA sont édités par :</P>
        <Items
          items={[
            <ToFill key="r">Raison sociale, forme juridique et capital</ToFill>,
            <>
              Siège : <ToFill>adresse</ToFill>
            </>,
            <>
              SIRET / RCS : <ToFill>numéro</ToFill>
            </>,
            <>
              TVA intracommunautaire : <ToFill>numéro</ToFill>
            </>,
            <>
              Contact : <ToFill>adresse e-mail de contact</ToFill>
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="Directeur de la publication">
        <P>
          <ToFill>Prénom et nom</ToFill>
        </P>
      </LegalSection>

      <LegalSection title="Hébergeur">
        <P>OVH SAS, 2 rue Kellermann, 59100 Roubaix, France · ovhcloud.com</P>
      </LegalSection>

      <LegalSection title="Propriété intellectuelle">
        <P>
          La marque Padel JA, son logo, ses textes et le code du site comme des applications sont
          protégés. Toute reproduction sans autorisation écrite est interdite. Padel JA n'est pas
          affilié à la Fédération Française de Tennis ; MOJA et Ten'Up sont des services de la FFT.
        </P>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <P>
          Le traitement des données est décrit dans la{' '}
          <LegalLink href="/confidentialite">politique de confidentialité</LegalLink>, et les règles
          d'utilisation dans les <LegalLink href="/cgu">conditions d'utilisation</LegalLink>.
        </P>
      </LegalSection>
    </LegalPage>
  )
}
