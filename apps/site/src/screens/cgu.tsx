'use client'

import { Items, LegalLink, LegalPage, LegalSection, P, ToFill } from '@/components/Legal'

export default function CguPage() {
  return (
    <LegalPage
      page="cgu"
      title="Conditions d'utilisation"
      description="Règles d'utilisation de Padel JA pour les juges-arbitres, les clubs et les joueurs : compte, tarifs, paiements en ligne, contenus et responsabilités."
      intro="Ces conditions s'appliquent au site padelja.qwetle.fr, à l'app web et aux applications Padel JA. En créant un compte, en inscrivant une paire ou en utilisant le service, tu les acceptes."
    >
      <LegalSection title="1. Le service">
        <P>
          Padel JA aide les juges-arbitres (JA) et les clubs à organiser des tournois de padel :
          import des fichiers MOJA, tableaux et poules, planning des pistes, convocations, scores,
          classement et paiement des inscriptions. Les joueurs et le public suivent les tournois sur
          des pages web, sans compte.
        </P>
        <P>
          Padel JA est un outil indépendant : il n'est ni édité ni approuvé par la Fédération
          Française de Tennis (FFT). MOJA reste l'outil officiel de la FFT, et le JA reste seul
          responsable des décisions sportives et de l'application du règlement.
        </P>
      </LegalSection>

      <LegalSection title="2. Compte et connexion">
        <Items
          items={[
            'Le compte se crée sans mot de passe : un lien et un code à 6 chiffres, valables 15 minutes, sont envoyés à ton adresse e-mail. Tu peux aussi te connecter avec Google ou Apple.',
            "Tu dois donner une adresse e-mail qui t'appartient et garder l'accès à ta boîte : quiconque la lit peut se connecter à ton compte.",
            "Un club est géré par ses membres (administrateur, JAP, adjoint), invités par e-mail. L'administrateur du club répond des accès qu'il donne.",
            'Tu peux supprimer ton compte à tout moment depuis « Mon compte ».',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Rôle du club et du JA">
        <P>
          Le club ou le JA qui organise un tournoi décide des données des joueurs qu'il y importe ou
          saisit, et de leur publication : il est responsable de ce traitement. Padel JA les traite
          pour son compte, comme sous-traitant, selon la{' '}
          <LegalLink href="/confidentialite">politique de confidentialité</LegalLink>. Le club
          s'engage à n'importer que des données obtenues légalement, utiles au tournoi, et à relayer
          les demandes des joueurs qui le concernent.
        </P>
        <P>
          Un JA peut mener un tournoi dans un club qui n'utilise pas Padel JA. Il est alors seul
          responsable des données des joueurs et prend les mêmes engagements que le club. S'il
          transmet ensuite ce tournoi au club, le club en devient responsable à son tour en
          acceptant le contrat de sous-traitance.
        </P>
      </LegalSection>

      <LegalSection title="4. Tarifs et abonnement Club Pro">
        <Items
          items={[
            <>
              L'organisation d'un tournoi est gratuite le jour J. Le détail des offres figure sur la
              page <LegalLink href="/tarifs">Tarifs</LegalLink>.
            </>,
            "L'abonnement Club Pro coûte 29 € HT par mois, payé par carte via Stripe. Il se renouvelle chaque mois et se résilie à tout moment depuis la page Abonnement de l'app : il prend fin à l'échéance de la période payée, sans remboursement de la période entamée.",
            'Un changement de prix est annoncé par e-mail au moins 30 jours avant de s’appliquer, et le club peut résilier avant cette date.',
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Inscriptions et paiements en ligne">
        <Items
          items={[
            "Quand un club ouvre le paiement en ligne, le prix de l'inscription est fixé par le club et encaissé directement sur le compte Stripe du club. Padel JA ne détient jamais cet argent : le club est le vendeur.",
            'Des frais de service de 1 € par joueur sont ajoutés au prix et reversés à Padel JA. Ils sont affichés avant le paiement.',
            "Chaque joueur paie sa part. La place de la paire est confirmée quand les deux parts sont payées ; le partenaire reçoit une relance tant que la sienne ne l'est pas.",
            "Remboursements : en cas de désistement, le club rembourse selon ses propres règles (délai et somme retenue affichés à l'inscription). Les frais de service ne sont remboursés que si le club annule l'épreuve ou reporte le tournoi à une date que le joueur refuse.",
            'Les données de carte bancaire sont saisies chez Stripe et ne passent jamais par Padel JA.',
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Contenus publiés">
        <P>
          Les noms des paires, tableaux, horaires, scores et résultats d'un tournoi sont publiés sur
          sa page publique, ainsi que les photos de matchs ajoutées par l'équipe d'arbitrage. Le nom
          des moins de 15 ans n'apparaît qu'en initiale. Un joueur peut demander que son nom soit
          masqué, ou qu'une photo soit retirée, depuis la page du tournoi ou en écrivant au club.
        </P>
        <P>Il est interdit d'utiliser Padel JA pour :</P>
        <Items
          items={[
            'publier des contenus illicites, injurieux ou qui portent atteinte aux droits d’autrui ;',
            "se faire passer pour un autre JA, un club ou un joueur, ou s'inscrire avec la licence d'un autre ;",
            "perturber le service, contourner ses limites d'accès ou en extraire les données en masse.",
          ]}
        />
        <P>
          En cas de manquement, Padel JA peut retirer un contenu, suspendre ou supprimer un compte,
          après avoir prévenu son titulaire sauf urgence.
        </P>
      </LegalSection>

      <LegalSection title="7. Disponibilité et responsabilité">
        <P>
          Padel JA fait le nécessaire pour que le service fonctionne en continu, en particulier les
          jours de tournoi : la saisie des scores et du pointage continue hors ligne et se
          synchronise au retour du réseau. Le service peut toutefois être interrompu pour
          maintenance ou en cas de panne. Le JA garde la maîtrise du tournoi et peut à tout moment
          exporter ses données (fichier MOJA, CSV, impression).
        </P>
        <P>
          Padel JA n'est pas responsable des décisions prises par le JA ou le club, des données
          qu'ils saisissent, ni des services de tiers (FFT, Stripe, opérateurs de SMS). Sa
          responsabilité envers un club est limitée aux sommes payées par ce club au cours des 12
          derniers mois, sauf faute lourde ou dommage corporel.
        </P>
      </LegalSection>

      <LegalSection title="8. Propriété intellectuelle">
        <P>
          La marque Padel JA, le site, les applications et leurs contenus sont protégés. Les données
          d'un tournoi restent celles du club qui l'organise ; il peut les exporter et les
          supprimer.
        </P>
      </LegalSection>

      <LegalSection title="9. Modification et droit applicable">
        <P>
          Ces conditions peuvent évoluer : la date de mise à jour figure en haut de la page, et les
          changements importants sont annoncés par e-mail ou dans l'app avant de s'appliquer. Elles
          sont soumises au droit français. En cas de litige, une solution amiable est recherchée
          d'abord ; à défaut, les tribunaux français sont compétents.
        </P>
        <P>
          Contact : <ToFill>adresse e-mail de contact</ToFill>. Éditeur : voir les{' '}
          <LegalLink href="/mentions-legales">mentions légales</LegalLink>.
        </P>
      </LegalSection>
    </LegalPage>
  )
}
