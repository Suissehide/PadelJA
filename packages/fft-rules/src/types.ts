export type MatchFormatCode = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'D1' | 'D2' | 'E' | 'F'
export type Gender = 'MEN' | 'WOMEN' | 'MIXED'
export type AgeGroup = 'U10' | 'U12' | 'U14' | 'U16' | 'U18' | 'SENIOR' | 'PLUS_45' | 'PLUS_55'
export type JapLevel = 'JAP1' | 'JAP2' | 'JAP3'

export type MatchFormat = {
  code: MatchFormatCode
  label: string
  /** Sets « classiques » à jouer (0 pour le format E). */
  sets: number
  gamesPerSet: number
  /** Score du jeu décisif (6 pour 6-6) ; null si pas de set classique. */
  tieBreakAt: number | null
  /** Point décisif à 40-40 (pas d'avantage). */
  decidingPoint: boolean
  /** Le set décisif est un super jeu décisif à 10 points (ou tout le match pour E). */
  superTieBreak: boolean
  /** Durée par défaut pour le planning, en minutes. La FFT n'en fixe pas : réglable par le JAP. */
  durationMin: number
  /** Repos minimum après ce match, en minutes. */
  restMin: number
}

/** Format libre hors FFT (PJA-110) : jamais pour une épreuve homologuée. */
export type CustomMatchFormat = Omit<MatchFormat, 'code'> & { code: 'CUSTOM' }
/** Format accepté par les moteurs de score : code FFT ou format complet. */
export type AnyMatchFormat = MatchFormatCode | Omit<MatchFormat, 'code'>

export type AgeGroupRule = { group: AgeGroup; minAge: number; maxAge: number | null }

/** Cahier des charges d'une catégorie (chapitre III) : format minimum par tour et balles neuves. */
export type CategorySpec = {
  /** Format minimum des premiers tours, des poules et des qualifications ; null = tous les formats. */
  format: MatchFormatCode | null
  /** Format minimum à partir d'un tour du tableau principal (2 = finale, 4 = demi-finales, 16 = 8es). */
  late?: { round: number; format: MatchFormatCode }
  /** Format minimum des matchs de classement ; null = tous les formats. */
  classification: MatchFormatCode | null
  balls: {
    /** 3 balles par piste (et par jour). */
    perCourt: boolean
    /** 3 balles neuves par match du tableau principal à partir de ce tour ; « ALL » : tous, poules comprises. */
    perMatchFrom: number | 'ALL' | null
    /** 3 balles neuves par match de classement jusqu'à cette place (4 = perdants des demies) ; « ALL » : tous. */
    classificationTo: number | 'ALL' | null
  }
}

/** Règles d'une saison FFT, figées sur un tournoi à sa création (champ `rulesVersion`). */
export type FftRules<C extends string = string> = {
  version: string
  /** Date de mise à jour du guide FFT source. */
  source: string
  /** Année sportive : du 1er septembre (année - 1) au 31 août. */
  sportingYear: number
  categories: readonly C[]
  ageGroups: readonly AgeGroupRule[]
  /** Âge minimum pour jouer en compétition. */
  minCompetitionAge: number
  formats: Record<MatchFormatCode, MatchFormat>
  /** Formats autorisés en jeunes (point décisif obligatoire, sauf E). */
  youthFormats: readonly MatchFormatCode[]
  minMatchesPerPair: { standard: number; shortFormats: number }
  /** En dessous, l'épreuve se joue sans être homologuée. */
  minPairsForHomologation: number
  /** Plage horaire des matchs : début au plus tôt, et aucun match ne commence à cette heure ou après (24 = minuit). */
  firstStartHour: number
  lastStartHour: number
  /** Repos minimum entre deux matchs sur deux journées, en minutes. */
  restBetweenDaysMin: number
  /** Repos après une série de matchs E : 15 min tous les 3 matchs consécutifs. */
  formatERestEvery: number
  /** Barèmes de points des tournois par paires (chapitre II). */
  points: PointsTable
  /** Catégorie maximale qu'un JAP peut diriger (null = toutes). */
  japMaxCategory: Record<JapLevel, C | null>
  /**
   * « Interdiction aux N meilleurs joueurs » (chapitre III) : un joueur classé dans le top N inclus
   * ne peut pas entrer. `mixed: false` : pas de limite en mixte. Catégorie absente : ouverte à tous.
   */
  /** Délai par défaut du cut, en jours avant le tournoi (PJA-103). */
  cutDays?: Partial<Record<C, number>>
  /** Formats minimum et balles neuves par catégorie (chapitre III, PJA-137). */
  specs?: Partial<Record<C, CategorySpec>>
  rankingCaps?: Partial<Record<C, { men: number; women: number; mixed: boolean }>>
}

export type PointsTable = {
  /** Bornes hautes des tranches de nombre de paires (barèmes « au nombre de paires »). */
  pairBrackets: readonly number[]
  /** Catégories dont les points dépendent du nombre de paires : une liste de points par tranche. */
  byPairs: Record<string, readonly (readonly number[])[]>
  /** Catégories à barème unique, messieurs (et mixtes) / dames. */
  fixed: Record<string, { men: readonly number[]; women: readonly number[] }>
}
