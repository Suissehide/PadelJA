/**
 * Textes de référence (français). Toute clé ajoutée ici doit exister dans chaque langue :
 * sinon `pnpm typecheck` échoue (contrôle de la CI). Le vocabulaire FFT (TDL, TMC, P100, W.O.) ne se traduit pas.
 */
export const fr = {
  'common.poweredBy': 'Propulsé par Padel JA',
  'common.language': 'Langue',
  'common.share': 'Partager',
  'common.close': 'Fermer',
  'common.copied': 'Texte copié',
  'common.shareCopy': 'Partager / copier',
  'common.image': 'Image',
  'public.tab.live': 'Direct',
  'public.tab.schedule': 'Ordre de jeu',
  'public.tab.draws': 'Tableaux',
  'public.tab.pools': 'Poules',
  'public.tab.photos': 'Photos',
  'public.tab.results': 'Résultats',
  'public.played': '{done}/{total} matchs joués',
  'public.courtFree': 'Piste libre',
  'public.next': 'Ensuite',
  'public.kicker': '{club} · du {from} au {to} · code {code}',
  'public.notFound': 'Tournoi introuvable',
  'public.register': 'S’inscrire en ligne →',
  'public.podium': 'Podium à partager →',
  'public.timeTbd': 'horaire à venir',
  'public.teamTbd': 'à venir',
  'public.courtTbd': 'piste à définir',
  'public.status.inProgress': 'EN COURS',
  'public.status.finished': 'TERMINÉ',
  'public.drawNotPublished': 'Tableau pas encore publié',
  'public.verifyDraw': 'Vérifier le tirage',
  'public.pool': '{event} · Poule {name}',
  'public.poolPoints': '{points} pts · {won}/{played}',
  'public.simulators': 'Mes points et catégories →',
  'public.noPools': 'Pas de poules dans ce tournoi',
  'public.ogDescription': '{club}, du {from} au {to} : ordre de jeu et résultats en direct',
  'photos.none': 'Pas encore de photo.',
  'photos.alt': 'Photo du tournoi',
  'photos.removal': 'Vous êtes sur la photo ? Demander le retrait',
  'photos.removalConfirm': 'Vous figurez sur cette photo ? Elle sera retirée tout de suite.',
  'gender.MEN': 'Messieurs',
  'gender.WOMEN': 'Dames',
  'gender.MIXED': 'Mixte',
} as const

export type MessageKey = keyof typeof fr
export type Messages = Record<MessageKey, string>
