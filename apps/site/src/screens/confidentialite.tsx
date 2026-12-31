'use client'

import { Items, LegalLink, LegalPage, LegalSection, P, Sub, ToFill } from '@/components/Legal'

export default function ConfidentialitePage() {
  return (
    <LegalPage
      page="confidentialite"
      title="Politique de confidentialité"
      description="Données collectées par Padel JA, pour quoi, combien de temps, chez quels prestataires, et comment exercer tes droits."
      intro="Version courte : Padel JA collecte ce qu'il faut pour organiser un tournoi, rien de plus. Les données sont hébergées en France, ne sont jamais vendues, et les noms des joueurs sont effacés 24 mois après le tournoi."
    >
      <LegalSection title="Qui est responsable">
        <Items
          items={[
            <>
              Pour les comptes des JA et des clubs, l'abonnement Club Pro et la mesure d'audience :
              Padel JA (voir les <LegalLink href="/mentions-legales">mentions légales</LegalLink>
              ), responsable du traitement.
            </>,
            "Pour les données des joueurs d'un tournoi (inscriptions, convocations, résultats) : le club ou le JA qui organise le tournoi en est responsable. Padel JA les traite pour son compte, comme sous-traitant, et seulement pour ce tournoi.",
          ]}
        />
        <P>
          Contact pour toute question ou pour exercer tes droits :{' '}
          <ToFill>adresse e-mail de contact</ToFill>.
        </P>
      </LegalSection>

      <LegalSection title="Données collectées et usages">
        <Sub>COMPTE DES JA ET DES MEMBRES D'UN CLUB</Sub>
        <Items
          items={[
            "Adresse e-mail, nom, et si tu les renseignes ta licence FFT et ton niveau d'arbitre : pour te connecter et t'identifier auprès du club. Base légale : exécution des conditions d'utilisation.",
            "Identifiant Google ou Apple si tu te connectes avec eux, et le nom qu'ils transmettent. Base légale : exécution des conditions d'utilisation.",
            'Sessions de connexion (adresse IP, navigateur ou appareil), visibles dans « Mon compte » : pour sécuriser ton compte. Base légale : intérêt légitime (sécurité).',
            'Actions sur un tournoi (journal des modifications) : pour retrouver qui a changé quoi. Base légale : intérêt légitime.',
          ]}
        />
        <Sub>JOUEURS D'UN TOURNOI (POUR LE COMPTE DU CLUB)</Sub>
        <Items
          items={[
            "Nom, prénom, sexe, année de naissance, numéro de licence, classement et club, importés du fichier MOJA ou saisis à l'inscription : pour constituer les paires, les tableaux et le classement.",
            "E-mail et téléphone, s'ils sont fournis : pour les convocations, les rappels de paiement et l'appel des matchs. Padel JA garde l'état d'envoi et de lecture des convocations.",
            'Présence le jour J, horaires, scores, forfaits et résultats : pour faire jouer le tournoi et le publier.',
            "Paiement de l'inscription : montant, état, date. Les numéros de carte restent chez Stripe.",
            'Photos de matchs ajoutées par l’équipe d’arbitrage, retirables sur simple demande depuis la page du tournoi.',
          ]}
        />
        <Sub>SPECTATEURS ET JOUEURS QUI SUIVENT UN TOURNOI</Sub>
        <Items
          items={[
            "Si tu actives les notifications : un identifiant de notification de ton appareil ou de ton navigateur, tes réglages, les paires et les épreuves que tu suis, pour te prévenir d'une place libérée, d'une convocation, de l'appel d'un match ou d'un résultat. Base légale : ton consentement, retirable en coupant les notifications.",
            "Si tu t'abonnes au calendrier de tes matchs : un lien privé, sans autre donnée.",
          ]}
        />
        <Sub>CLUBS ABONNÉS À CLUB PRO</Sub>
        <Items
          items={[
            "Nom du club, adresse de facturation et historique des factures, gérés avec Stripe : pour facturer l'abonnement. Base légale : exécution du contrat et obligation comptable.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Ce qui est public">
        <P>
          La page publique d'un tournoi montre les noms des paires, les horaires, les tableaux, les
          scores et les résultats. Elle ne montre jamais l'e-mail, le téléphone, la licence ni
          l'année de naissance. Le nom des moins de 15 ans n'apparaît qu'en initiale, et tout joueur
          peut demander que son nom soit masqué (« Joueur masqué »).
        </P>
        <P>
          Le calendrier public des tournois FFT peut être lu sur les pages publiques de Ten'Up pour
          aider les JA à retrouver leurs tournois. Aucune donnée de joueur n'y est collectée.
        </P>
      </LegalSection>

      <LegalSection title="Durées de conservation">
        <Items
          items={[
            "Données nominatives d'un tournoi : effacées automatiquement 24 mois après son archivage. Les résultats restent, sans nom, licence ni contact (« Joueur anonymisé »).",
            "Compte : tant qu'il existe. Tu peux le supprimer depuis « Mon compte » ; ce qui t'identifie est alors effacé.",
            "Sessions de connexion : 30 jours après le dernier usage, ou jusqu'à ta déconnexion.",
            "Identifiant de notification : jusqu'à ce que tu coupes les notifications ou désinstalles l'app.",
            'Factures et paiements : 10 ans, durée imposée par le droit comptable.',
            'Sauvegardes de la base : 30 jours, puis une par semaine pendant 4 semaines et une par mois pendant 6 mois, chiffrées.',
          ]}
        />
      </LegalSection>

      <LegalSection title="Prestataires">
        <P>Les données ne sont ni vendues ni louées. Elles sont traitées par :</P>
        <Items
          items={[
            "OVHcloud (France) : hébergement du site, de l'app, de l'API, de la base de données et de ses sauvegardes ;",
            'Resend : envoi des e-mails (connexion, convocations, reçus) ;',
            'Stripe : paiement des inscriptions (pour le compte du club) et abonnement Club Pro ;',
            'SMSFactor (France) : envoi des SMS de convocation et d’appel, si le club les utilise ;',
            'Expo, Apple, Google, Microsoft et Mozilla : acheminement des notifications vers ton téléphone ou ton navigateur ;',
            'Google et Apple : seulement si tu choisis de te connecter avec eux ;',
            <>
              Suivi des erreurs techniques : <ToFill>nom et pays du service</ToFill>.
            </>,
          ]}
        />
        <P>
          Resend, Expo et Stripe peuvent traiter des données aux États-Unis. Ces transferts sont
          encadrés par les clauses contractuelles types de la Commission européenne ou par le Data
          Privacy Framework.
        </P>
      </LegalSection>

      <LegalSection title="Cookies et mesure d'audience">
        <P>
          Padel JA ne dépose aucun cookie publicitaire ni traceur tiers. Le seul cookie garde ta
          session ouverte une fois connecté : indispensable au service, il ne demande pas de
          consentement. L'app garde aussi sur ton appareil ta langue et les données nécessaires au
          mode hors ligne. La mesure d'audience (Umami, hébergé par Padel JA) est anonyme et sans
          cookie : elle compte les visites sans te suivre d'un site à l'autre.
        </P>
      </LegalSection>

      <LegalSection title="Tes droits">
        <P>
          Tu peux accéder à tes données, les faire corriger ou effacer, t'opposer à leur
          publication, en limiter l'usage et en obtenir une copie. Depuis « Mon compte », tu
          exportes tes données et supprimes ton compte toi-même.
        </P>
        <P>
          Pour les données d'un tournoi (inscription, résultats, convocations), adresse-toi au club
          organisateur : c'est lui qui décide. Padel JA lui transmet toute demande reçue et l'aide à
          y répondre. Sans réponse satisfaisante, tu peux saisir la CNIL (cnil.fr).
        </P>
      </LegalSection>
    </LegalPage>
  )
}
