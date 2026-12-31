import { BY_PAIRS_2027, FIXED_2027, PAIR_BRACKETS } from './points-2026-2027'
import type { CategorySpec, FftRules, MatchFormat, MatchFormatCode } from './types'

// Source : FFT, Guide de la compétition padel, chapitre I « Règles générales », année sportive 2027
// (MAJ juillet 2026), pages 4, 15 à 18 et 34. À faire relire par le JAP pilote (PJA-15).

export const CATEGORIES_2027 = [
  'P25',
  'P50',
  'P100',
  'P250',
  'P500',
  'P1000',
  'P2000',
  'P3000',
] as const
export type Category2027 = (typeof CATEGORIES_2027)[number]

const f = (
  code: MatchFormatCode,
  label: string,
  rest: Omit<MatchFormat, 'code' | 'label'>,
): MatchFormat => ({ code, label, ...rest })

// Chapitre III « Cahiers des charges des tournois », MAJ juillet 2026, pages 12 (P25 à P250) et 15 (P500 à P3000).
// Les +45 et +55 suivent les mêmes lignes (page 20) ; les jeunes aussi pour les formats (page 1).
const P2000_3000: CategorySpec = {
  format: 'B1',
  late: { round: 16, format: 'A1' },
  classification: 'B1',
  balls: { perCourt: false, perMatchFrom: 'ALL', classificationTo: 'ALL' },
}
const SPECS_2027: Record<Category2027, CategorySpec> = {
  P25: {
    format: null,
    classification: null,
    balls: { perCourt: true, perMatchFrom: null, classificationTo: null },
  },
  P50: {
    format: 'D2',
    classification: 'D2',
    balls: { perCourt: true, perMatchFrom: null, classificationTo: null },
  },
  P100: {
    format: 'D2',
    classification: 'D2',
    balls: { perCourt: true, perMatchFrom: 4, classificationTo: 4 },
  },
  P250: {
    format: 'D2',
    late: { round: 2, format: 'B2' },
    classification: 'D2',
    balls: { perCourt: true, perMatchFrom: 4, classificationTo: 4 },
  },
  P500: {
    format: 'D2',
    late: { round: 4, format: 'B2' },
    classification: 'D2',
    balls: { perCourt: false, perMatchFrom: 'ALL', classificationTo: 8 },
  },
  P1000: {
    format: 'B2',
    late: { round: 16, format: 'A2' },
    classification: 'D2',
    balls: { perCourt: false, perMatchFrom: 'ALL', classificationTo: 'ALL' },
  },
  P2000: P2000_3000,
  P3000: P2000_3000,
}

export const RULES_2026_2027: FftRules<Category2027> = {
  version: '2026-2027',
  source: 'Guide de la compétition padel FFT, chapitre I, MAJ juillet 2026',
  sportingYear: 2027,
  categories: CATEGORIES_2027,
  // Chapitre III « Cahiers des charges des tournois », MAJ février 2026, pages 9 et 16
  // Chapitre I, page 36 : sélection au poids, clôture à J-7 (P500, P1000) ou J-14 (P2000, P3000)
  cutDays: { P500: 7, P1000: 7, P2000: 14, P3000: 14 },
  specs: SPECS_2027,
  rankingCaps: {
    P25: { men: 30000, women: 3000, mixed: true },
    P50: { men: 10000, women: 1000, mixed: true },
    P100: { men: 3000, women: 300, mixed: true },
    P250: { men: 800, women: 100, mixed: false },
  },
  ageGroups: [
    { group: 'U10', minAge: 9, maxAge: 10 },
    { group: 'U12', minAge: 11, maxAge: 12 },
    { group: 'U14', minAge: 13, maxAge: 14 },
    { group: 'U16', minAge: 15, maxAge: 16 },
    { group: 'U18', minAge: 17, maxAge: 18 },
    { group: 'SENIOR', minAge: 19, maxAge: 44 },
    { group: 'PLUS_45', minAge: 45, maxAge: 54 },
    { group: 'PLUS_55', minAge: 55, maxAge: null },
  ],
  minCompetitionAge: 9,
  // ponytail: durées par défaut non officielles (milieu des fourchettes constatées), le JAP les ajuste par épreuve
  formats: {
    A1: f('A1', '3 sets à 6 jeux, jeu décisif à 6-6', {
      sets: 3,
      gamesPerSet: 6,
      tieBreakAt: 6,
      decidingPoint: false,
      superTieBreak: false,
      durationMin: 120,
      restMin: 90,
    }),
    A2: f('A2', '3 sets à 6 jeux, jeu décisif à 6-6, point décisif', {
      sets: 3,
      gamesPerSet: 6,
      tieBreakAt: 6,
      decidingPoint: true,
      superTieBreak: false,
      durationMin: 105,
      restMin: 90,
    }),
    B1: f('B1', '2 sets à 6 jeux, jeu décisif à 6-6, super jeu décisif au 3e set', {
      sets: 2,
      gamesPerSet: 6,
      tieBreakAt: 6,
      decidingPoint: false,
      superTieBreak: true,
      durationMin: 90,
      restMin: 60,
    }),
    B2: f('B2', '2 sets à 6 jeux, jeu décisif à 6-6, super jeu décisif au 3e set, point décisif', {
      sets: 2,
      gamesPerSet: 6,
      tieBreakAt: 6,
      decidingPoint: true,
      superTieBreak: true,
      durationMin: 75,
      restMin: 60,
    }),
    C1: f('C1', '2 sets à 4 jeux, jeu décisif à 4-4, super jeu décisif au 3e set', {
      sets: 2,
      gamesPerSet: 4,
      tieBreakAt: 4,
      decidingPoint: false,
      superTieBreak: true,
      durationMin: 60,
      restMin: 30,
    }),
    C2: f('C2', '2 sets à 4 jeux, jeu décisif à 4-4, super jeu décisif au 3e set, point décisif', {
      sets: 2,
      gamesPerSet: 4,
      tieBreakAt: 4,
      decidingPoint: true,
      superTieBreak: true,
      durationMin: 50,
      restMin: 30,
    }),
    D1: f('D1', '1 set à 9 jeux, jeu décisif à 8-8', {
      sets: 1,
      gamesPerSet: 9,
      tieBreakAt: 8,
      decidingPoint: false,
      superTieBreak: false,
      durationMin: 50,
      restMin: 30,
    }),
    D2: f('D2', '1 set à 9 jeux, jeu décisif à 8-8, point décisif', {
      sets: 1,
      gamesPerSet: 9,
      tieBreakAt: 8,
      decidingPoint: true,
      superTieBreak: false,
      durationMin: 45,
      restMin: 30,
    }),
    E: f('E', '1 super jeu décisif à 10 points', {
      sets: 0,
      gamesPerSet: 0,
      tieBreakAt: null,
      decidingPoint: false,
      superTieBreak: true,
      durationMin: 15,
      restMin: 0,
    }),
    F: f('F', '1 set à 4 jeux, jeu décisif à 3-3, point décisif', {
      sets: 1,
      gamesPerSet: 4,
      tieBreakAt: 3,
      decidingPoint: true,
      superTieBreak: false,
      durationMin: 25,
      restMin: 15,
    }),
  },
  youthFormats: ['A2', 'B2', 'C2', 'D2', 'E'],
  minMatchesPerPair: { standard: 3, shortFormats: 5 },
  minPairsForHomologation: 4,
  firstStartHour: 7,
  lastStartHour: 24,
  restBetweenDaysMin: 12 * 60,
  formatERestEvery: 3,
  points: { pairBrackets: PAIR_BRACKETS, byPairs: BY_PAIRS_2027, fixed: FIXED_2027 },
  japMaxCategory: { JAP1: 'P100', JAP2: 'P2000', JAP3: null },
}
