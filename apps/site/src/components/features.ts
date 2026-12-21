// Contenu des pages fonctionnalités du site vitrine, repris des maquettes « Site pages ».

export const FEATURE_GROUPS = [
  { key: 'avant', label: 'Avant le tournoi' },
  { key: 'jourj', label: 'Le jour J' },
  { key: 'apres', label: 'Après le tournoi' },
] as const

export type Feature = {
  slug: string
  group: (typeof FEATURE_GROUPS)[number]['key']
  title: string
  summary: string
  h1: string
  lead: string
  points: string[]
  steps: [string, string][]
  faq: [string, string][]
}

export const FEATURES: Feature[] = [
  {
    slug: 'inscription-tournoi-padel-en-ligne',
    group: 'avant',
    title: 'Inscriptions en ligne',
    summary:
      "Les paires s'inscrivent seules, avec leurs deux licences. Le club encaisse directement.",
    h1: 'Inscriptions en ligne pour tes tournois de padel',
    lead: "Les paires s'inscrivent seules, avec leurs deux licences. Le club encaisse directement.",
    points: [
      'Licences, classement et âge vérifiés',
      "Liste d'attente automatique",
      'Paiement en ligne, +1 € par joueur',
    ],
    steps: [
      ['Tu ouvres le tournoi', 'Prix, places, catégorie.'],
      ["Les paires s'inscrivent", 'Depuis le lien ou le QR code.'],
      ['Tu valides', 'Les cas douteux sont signalés.'],
    ],
    faq: [
      [
        'Qui paie les frais ?',
        '1 € par joueur payé en ligne, ajouté au prix ou pris sur la recette du club, au choix du club. Les frais bancaires de Stripe sont à sa charge.',
      ],
      ['Et le paiement sur place ?', 'Possible, et suivi dans la même liste.'],
      ['Les remboursements ?', "Depuis l'app, en un geste."],
    ],
  },
  {
    slug: 'moja-padel-fft',
    group: 'avant',
    title: 'Import et export MOJA',
    summary:
      'Tu reprends ton tournoi depuis MOJA et tu y renvoies le classement final, sans ressaisie.',
    h1: 'Import et export MOJA pour le padel',
    lead: 'Tu reprends ton tournoi depuis MOJA et tu y renvoies le classement final, sans ressaisie.',
    points: [
      'Import du fichier MOJA',
      'Différences repérées à chaque import',
      'Classement final au format MOJA',
    ],
    steps: [
      ['Exporte depuis MOJA', 'Le fichier de ton tournoi.'],
      ['Dépose-le ici', 'Paires et classements repris.'],
      ['Renvoie le classement', 'À la fin de la journée.'],
    ],
    faq: [
      ['Faut-il un accès spécial ?', "Non, l'export MOJA habituel suffit."],
      ['Et si MOJA change ?', 'Les formats sont suivis et mis à jour.'],
      ['Mes données vont où ?', 'Elles restent dans ton tournoi.'],
    ],
  },
  {
    slug: 'tirage-au-sort-direct-padel',
    group: 'avant',
    title: 'Tirage au sort',
    summary: 'Têtes de série placées, tirage diffusé sur la TV du club et la page du tournoi.',
    h1: 'Tirage au sort en direct pour tes tournois',
    lead: 'Têtes de série placées, tirage diffusé sur la TV du club et la page du tournoi.',
    points: [
      'Têtes de série selon le règlement',
      "Tirage rejouable à l'identique",
      'Diffusion en direct sur la TV',
    ],
    steps: [
      ['Tu fixes les têtes de série', 'Proposées selon les classements.'],
      ['Tu lances le tirage', "Boule par boule ou d'un coup."],
      ['Tout le monde voit', 'Sur la TV et le téléphone.'],
    ],
    faq: [
      ['Le tirage est-il contrôlable ?', 'Oui, il se rejoue avec le même code.'],
      ['On peut corriger ?', 'Oui, avec un motif noté au journal.'],
      ['Sans TV ?', 'La page du tournoi suffit.'],
    ],
  },
  {
    slug: 'simulation-tournoi-padel',
    group: 'avant',
    title: 'Simulation',
    summary: 'Nombre de paires, pistes, horaire : tu vois le format qui tient dans la journée.',
    h1: 'Simule ton tournoi de padel avant de le lancer',
    lead: 'Nombre de paires, pistes, horaire : tu vois le format qui tient dans la journée.',
    points: ['Format FFT conseillé', 'Heure de fin estimée', 'Alternatives comparées'],
    steps: [
      ['Tu entres tes contraintes', 'Paires, pistes, horaire.'],
      ['Tu compares', '2 ou 3 formats possibles.'],
      ['Tu crées le tournoi', 'Avec le format choisi.'],
    ],
    faq: [
      ["C'est gratuit ?", 'Oui, sans compte.'],
      ['Les durées sont fiables ?', 'Elles suivent les formats FFT.'],
      ['Et le jour J ?', 'Le planning se recale en direct.'],
    ],
  },
  {
    slug: 'planning-tournoi-padel',
    group: 'jourj',
    title: 'Planning des pistes',
    summary: 'Une grille pistes et heures qui se recale toute seule quand un match déborde.',
    h1: 'Planning des pistes pour tournoi de padel',
    lead: 'Une grille pistes et heures qui se recale toute seule quand un match déborde.',
    points: ['Glisser-déposer des matchs', 'Heure de fin en direct', 'Alerte de repos insuffisant'],
    steps: [
      ['Le planning se crée', 'Selon le format et les pistes.'],
      ['Tu ajustes', 'Glisse un match, tout suit.'],
      ['Les joueurs sont prévenus', 'Nouvelle heure envoyée.'],
    ],
    faq: [
      ['Une piste ferme ?', 'Ses matchs sont redistribués.'],
      ['Le repos FFT ?', 'Vérifié, avec alerte.'],
      ['Sur téléphone ?', "Oui, et sur l'ordinateur."],
    ],
  },
  {
    slug: 'saisie-score-direct-padel',
    group: 'jourj',
    title: 'Saisie du score',
    summary: "Toi, tes adjoints ou les joueurs par QR code. Tu valides, c'est publié.",
    h1: 'Saisie du score en direct au padel',
    lead: "Toi, tes adjoints ou les joueurs par QR code. Tu valides, c'est publié.",
    points: [
      'Gros boutons, même au soleil',
      'Contrôle de cohérence du score',
      'Score des joueurs validé par le JA',
    ],
    steps: [
      ['Fin du match', 'Score saisi sur la piste.'],
      ['Vérification', 'Score impossible signalé.'],
      ['Publication', 'Tableaux mis à jour.'],
    ],
    faq: [
      ['Sans réseau ?', 'Ça marche, tout part ensuite.'],
      ['Point par point ?', 'Possible, ou score final seul.'],
      ['Les joueurs peuvent tricher ?', "Non : l'adversaire confirme, le JA valide."],
    ],
  },
  {
    slug: 'affichage-tv-tournoi-padel',
    group: 'jourj',
    title: 'Affichage TV',
    summary: 'Matchs en cours, prochains appels et classements sur la TV du club, avec ton logo.',
    h1: 'Affichage TV pour tournoi de padel',
    lead: 'Matchs en cours, prochains appels et classements sur la TV du club, avec ton logo.',
    points: ['Rotation automatique des écrans', 'Logo et couleurs du club', 'Bandeau partenaires'],
    steps: [
      ['Ouvre le lien sur la TV', 'Navigateur ou clé HDMI.'],
      ['Choisis les écrans', 'En jeu, classements, tirage.'],
      ['Laisse tourner', 'Tout se met à jour seul.'],
    ],
    faq: [
      ['Quel matériel ?', 'Toute TV avec navigateur.'],
      ['Plusieurs TV ?', 'Oui, avec Club Pro.'],
      ['Ça coupe sans réseau ?', 'Le dernier état reste affiché.'],
    ],
  },
  {
    slug: 'convocation-tournoi-padel',
    group: 'jourj',
    title: 'Convocations',
    summary: 'Heure, piste et adversaire envoyés par créneau. Tu vois qui a lu.',
    h1: 'Convocations et messages aux joueurs',
    lead: 'Heure, piste et adversaire envoyés par créneau. Tu vois qui a lu.',
    points: ['SMS, e-mail ou WhatsApp', 'Accusé de lecture', 'Message à tous en un geste'],
    steps: [
      ['Tu choisis le créneau', 'Les paires concernées.'],
      ['Le message part', 'Avec les infos de chacun.'],
      ['Tu suis la lecture', 'Relance automatique.'],
    ],
    faq: [
      ['Ça coûte des SMS ?', 'Inclus dans les formules.'],
      ['Un retard ?', 'Nouvelle heure envoyée aux paires.'],
      ['Sans app ?', 'SMS ou e-mail suffisent.'],
    ],
  },
  {
    slug: 'organiser-tournoi-padel-a-plusieurs',
    group: 'jourj',
    title: 'Organiser à plusieurs',
    summary: 'Invite tes adjoints. Chacun a ses droits, chaque action est notée.',
    h1: 'Organiser un tournoi de padel à plusieurs',
    lead: 'Invite tes adjoints. Chacun a ses droits, chaque action est notée.',
    points: ['Droits par rôle', 'Journal des actions', 'Plusieurs téléphones en même temps'],
    steps: [
      ['Tu invites', 'Par e-mail ou lien.'],
      ['Tu donnes un rôle', 'Scores, appels, ou tout.'],
      ['Vous travaillez ensemble', 'En temps réel.'],
    ],
    faq: [
      ["Combien d'adjoints ?", 'Autant que nécessaire.'],
      ['Deux saisies du même match ?', 'Tu choisis la bonne.'],
      ['Qui voit le journal ?', 'Le JA et le club.'],
    ],
  },
  {
    slug: 'mode-hors-ligne-padel',
    group: 'jourj',
    title: 'Mode hors ligne',
    summary:
      'Au fond de la salle ou en extérieur, tu continues à saisir. Tout part au retour du réseau.',
    h1: 'Un logiciel de tournoi qui marche sans réseau',
    lead: 'Au fond de la salle ou en extérieur, tu continues à saisir. Tout part au retour du réseau.',
    points: ['Saisies gardées sur le téléphone', 'Synchronisation automatique', 'Aucun doublon'],
    steps: [
      ['Le réseau coupe', 'Un bandeau te prévient.'],
      ['Tu continues', 'Scores et appels gardés.'],
      ['Le réseau revient', 'Tout part en ordre.'],
    ],
    faq: [
      ['Combien de temps hors ligne ?', 'Toute la journée si besoin.'],
      ['La TV suit ?', 'Elle se met à jour au retour.'],
      ['Risque de perte ?', 'Non, chaque saisie est stockée.'],
    ],
  },
  {
    slug: 'page-club-padel',
    group: 'apres',
    title: 'Page club',
    summary: 'Tes tournois à venir, les inscriptions et les résultats, sur une page à ton nom.',
    h1: 'Une page publique pour ton club de padel',
    lead: 'Tes tournois à venir, les inscriptions et les résultats, sur une page à ton nom.',
    points: ['Calendrier des tournois', 'Inscriptions directes', 'Lien à partager partout'],
    steps: [
      ['Tu ajoutes ton logo', 'Et tes couleurs.'],
      ["Tes tournois s'affichent", 'Automatiquement.'],
      ['Tu partages le lien', 'Réseaux, site, affiche.'],
    ],
    faq: [
      ["C'est payant ?", 'Inclus dans toutes les formules.'],
      ['Sur mon site ?', 'Oui, avec un widget.'],
      ['Les anciens résultats ?', 'Ils restent consultables.'],
    ],
  },
  {
    slug: 'marque-blanche-tournoi-padel',
    group: 'apres',
    title: 'Marque blanche',
    summary: 'Ton adresse, ton logo, tes couleurs. Padel JA disparaît des pages publiques.',
    h1: 'Tes pages de tournoi à ton nom',
    lead: 'Ton adresse, ton logo, tes couleurs. Padel JA disparaît des pages publiques.',
    points: ['Adresse web du club', 'Mention Padel JA masquée', 'Convocations à ton nom'],
    steps: [
      ["Tu choisis l'adresse", 'tournois.ton-club.fr'],
      ['Tu valides le domaine', 'En une étape.'],
      ['Tout passe à tes couleurs', 'Pages, TV, messages.'],
    ],
    faq: [
      ['Quelle formule ?', 'Club Pro.'],
      ["Et l'app joueur ?", 'Elle affiche ton logo.'],
      ["C'est long ?", 'Quelques minutes.'],
    ],
  },
  {
    slug: 'sponsoring-tournoi-padel',
    group: 'apres',
    title: 'Partenaires et sponsors',
    summary: 'Un bandeau sur la TV, un logo sur la page du tournoi. Un argument pour tes sponsors.',
    h1: 'Montre tes partenaires pendant le tournoi',
    lead: 'Un bandeau sur la TV, un logo sur la page du tournoi. Un argument pour tes sponsors.',
    points: ['Bandeau TV', 'Logo sur la page publique', 'Écran partenaire en rotation'],
    steps: [
      ['Tu ajoutes tes partenaires', 'Logo et message.'],
      ['Tu choisis où', 'TV, page, convocations.'],
      ['Ils sont vus', 'Toute la journée.'],
    ],
    faq: [
      ['Combien de partenaires ?', 'Sans limite avec Club Pro.'],
      ['On peut vendre ces espaces ?', "Oui, c'est ton club."],
      ['Des statistiques ?', 'Vues de la page du tournoi.'],
    ],
  },
  {
    slug: 'rapport-juge-arbitre-padel',
    group: 'apres',
    title: 'Rapport du JA',
    summary:
      'Incidents, forfaits, balles et frais : le rapport sort en PDF à la fin de la journée.',
    h1: 'Rapport du juge-arbitre et note de frais',
    lead: 'Incidents, forfaits, balles et frais : le rapport sort en PDF à la fin de la journée.',
    points: ["Incidents notés au fil de l'eau", 'Note de frais calculée', 'PDF signé à envoyer'],
    steps: [
      ['Tu notes les incidents', 'Pendant la journée.'],
      ['Tu ajoutes tes frais', 'Kilomètres, repas.'],
      ['Le PDF est prêt', 'À envoyer au club.'],
    ],
    faq: [
      ["C'est obligatoire ?", 'Non, mais pratique.'],
      ['Le barème km ?', 'Celui de la saison.'],
      ['Sans compte ?', 'Un outil gratuit existe.'],
    ],
  },
]

export const featureBySlug = (slug: string) => FEATURES.find((f) => f.slug === slug)
