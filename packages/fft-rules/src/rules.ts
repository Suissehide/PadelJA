import { RULES_2026_2027 } from './season-2026-2027'
import type {
  AgeGroup,
  CustomMatchFormat,
  FftRules,
  Gender,
  JapLevel,
  MatchFormat,
  MatchFormatCode,
} from './types'

/** Toutes les versions publiées. Une nouvelle saison s'ajoute ici, les anciennes ne bougent plus. */
export const RULES_VERSIONS: Record<string, FftRules> = { '2026-2027': RULES_2026_2027 }
export const CURRENT_RULES_VERSION = '2026-2027'

let active = CURRENT_RULES_VERSION
/** Saison appliquée aux nouveaux tournois : celle du code, puis celle activée par la bascule (PJA-80). */
export const currentRulesVersion = () => active
export function activateRules(version: string) {
  getRules(version)
  active = version
}

/** Règles d'une version (celle figée sur le tournoi) ; la saison en cours par défaut. */
export function getRules(version: string = active): FftRules {
  const rules = RULES_VERSIONS[version]
  if (!rules) throw new Error(`Règles FFT inconnues : ${version}`)
  return rules
}

export function isCategory(value: string, version?: string): boolean {
  return getRules(version).categories.includes(value)
}

/** Points du vainqueur annoncés par la catégorie (P250 → 250). */
export function categoryPoints(category: string): number {
  return Number(category.slice(1))
}

export const MATCH_FORMATS: readonly MatchFormatCode[] = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
  'D1',
  'D2',
  'E',
  'F',
]
export const isMatchFormat = (value: string): value is MatchFormatCode =>
  (MATCH_FORMATS as readonly string[]).includes(value)

/** Sets à gagner : meilleur des 3 pour 2 sets + super jeu décisif, des 5 pour 5 sets, etc. */
export const setsToWin = (f: Pick<MatchFormat, 'sets' | 'superTieBreak'>) =>
  f.sets === 0 ? 1 : Math.ceil((f.sets + (f.superTieBreak ? 1 : 0)) / 2)

export function getMatchFormat(code: MatchFormatCode, version?: string): MatchFormat {
  return getRules(version).formats[code]
}

const isShort = (code: MatchFormatCode) => code === 'E' || code === 'F'

/**
 * Repos minimum (minutes) avant le match suivant. Pour le format E, le repos de 15 min ne tombe
 * qu'après 3 matchs E consécutifs : `consecutive` = nombre de matchs E enchaînés, celui-ci compris.
 */
export function minRest(code: MatchFormatCode, consecutive = 1, version?: string): number {
  const rules = getRules(version)
  if (code === 'E') return consecutive % rules.formatERestEvery === 0 ? 15 : 0
  return rules.formats[code].restMin
}

const count = (formats: readonly MatchFormatCode[], codes: readonly MatchFormatCode[]) =>
  formats.filter((c) => codes.includes(c)).length

const A: MatchFormatCode[] = ['A1', 'A2']
const B: MatchFormatCode[] = ['B1', 'B2']
const CD: MatchFormatCode[] = ['C1', 'C2', 'D1', 'D2']
const EF: MatchFormatCode[] = ['E', 'F']

/**
 * Contrôle des matchs d'un joueur sur une journée (formats joués ce jour-là), page 17 du guide 2027.
 * Renvoie la liste des règles enfreintes ; vide si la journée est conforme.
 */
export function checkDailyLoad(formats: readonly MatchFormatCode[]): string[] {
  const n = formats.length
  const errors: string[] = []
  const a = count(formats, A)
  const b = count(formats, B)
  const cd = count(formats, CD)
  const ef = count(formats, EF)
  if (n <= 2) return errors
  if (n <= 5 && ef) errors.push(`${n} matchs dans la journée : formats E et F interdits`)
  if (n === 3 && a > 2) errors.push('3 matchs dans la journée : 2 au maximum en A1/A2')
  if (n === 4) {
    if (cd < 1) errors.push('4 matchs dans la journée : 1 match obligatoire en C1/C2/D1/D2')
    if (a > 2) errors.push('4 matchs dans la journée : 2 au maximum en A1/A2')
  }
  if (n === 5) {
    if (a) errors.push('5 matchs dans la journée : formats A1/A2 interdits')
    if (cd < 3) errors.push('5 matchs dans la journée : 3 matchs minimum en C1/C2/D1/D2')
    if (b > 2) errors.push('5 matchs dans la journée : 2 au maximum en B1/B2')
  }
  if (n === 6 && cd !== 6) errors.push('6 matchs dans la journée : formats C1/C2/D1/D2 uniquement')
  if (n >= 7 && cd + ef !== n) errors.push(`${n} matchs dans la journée : formats E ou F, et C/D`)
  if (n >= 7 && cd > 2) errors.push(`${n} matchs dans la journée : 2 au maximum en C1/C2/D1/D2`)
  return errors
}

/**
 * Nombre maximum de matchs par jour pour un joueur qui ne joue que ce format (null = pas de limite
 * fixée par le guide, cas des formats courts E/F au-delà de 7 matchs).
 */
export function maxMatchesPerDay(code: MatchFormatCode): number | null {
  if (isShort(code)) return null
  let max = 1
  for (let n = 2; n <= 12; n++) if (!checkDailyLoad(Array(n).fill(code)).length) max = n
  return max
}

/** Matchs minimum à proposer à chaque paire selon le format de l'épreuve. */
export function minMatchesPerPair(code: MatchFormatCode, version?: string): number {
  const { minMatchesPerPair: m } = getRules(version)
  return isShort(code) ? m.shortFormats : m.standard
}

/** Année sportive d'une date : la saison 2027 va du 1er septembre 2026 au 31 août 2027. */
export function sportingYearOf(date: Date): number {
  return date.getUTCMonth() >= 8 ? date.getUTCFullYear() + 1 : date.getUTCFullYear()
}

/**
 * Catégorie d'âge FFT : âge = année sportive − année de naissance (millésime). null si le joueur
 * est trop jeune pour la compétition (8 ans ou moins).
 */
export function ageCategory(
  birthYear: number,
  sportingYear: number,
  version?: string,
): AgeGroup | null {
  const age = sportingYear - birthYear
  const rules = getRules(version)
  if (age < rules.minCompetitionAge) return null
  return (
    rules.ageGroups.find((g) => age >= g.minAge && (g.maxAge === null || age <= g.maxAge))?.group ??
    null
  )
}

const ADULTS: AgeGroup[] = ['SENIOR', 'PLUS_45', 'PLUS_55']

/**
 * Un joueur peut-il entrer dans une épreuve de cette catégorie d'âge ? Adultes : on peut toujours
 * descendre (un +55 joue en +45 ou en seniors). Jeunes : le U10 se limite aux U10, U12 et U14 ;
 * les autres sur-classements (tableau page 6, certificat médical) sont à valider par le JAP.
 */
export function canEnterAgeGroup(player: AgeGroup, event: AgeGroup): boolean {
  if (ADULTS.includes(player))
    return ADULTS.indexOf(event) >= 0 && ADULTS.indexOf(event) <= ADULTS.indexOf(player)
  if (player === 'U10') return ['U10', 'U12', 'U14'].includes(event)
  const youth: AgeGroup[] = ['U10', 'U12', 'U14', 'U16', 'U18', 'SENIOR']
  return youth.indexOf(event) >= youth.indexOf(player)
}

/** Formats autorisés pour une épreuve : les jeunes jouent avec point décisif (ou au format E). */
export function allowedFormats(ageGroup: AgeGroup, version?: string): readonly MatchFormatCode[] {
  return ADULTS.includes(ageGroup) ? MATCH_FORMATS : getRules(version).youthFormats
}

/** Paire valide pour le genre de l'épreuve : mixte = une femme et un homme. Dames en épreuve messieurs : selon le cahier des charges. */
export function isPairAllowed(
  gender: Gender,
  sexes: readonly ['M' | 'F', 'M' | 'F'],
  womenAllowedInMen = false,
) {
  const women = sexes.filter((s) => s === 'F').length
  if (gender === 'MIXED') return women === 1
  if (gender === 'WOMEN') return women === 2
  return women === 0 || womenAllowedInMen
}

/** Le JAP peut-il diriger un tournoi de cette catégorie ? JAP1 jusqu'au P100, JAP2 jusqu'au P2000, JAP3 tout. */
export function canRefereeCategory(level: JapLevel, category: string, version?: string): boolean {
  const max = getRules(version).japMaxCategory[level]
  return max === null || categoryPoints(category) <= categoryPoints(max)
}

/** Heure de début autorisée (minutes depuis minuit) : pas avant 7 h, rien ne commence après minuit. */
export function isAllowedStart(minutesFromMidnight: number, version?: string): boolean {
  const { firstStartHour, lastStartHour } = getRules(version)
  return minutesFromMidnight >= firstStartHour * 60 && minutesFromMidnight < lastStartHour * 60
}

const AGE_LABEL: Record<AgeGroup, string> = {
  U10: 'U10',
  U12: 'U12',
  U14: 'U14',
  U16: 'U16',
  U18: 'U18',
  SENIOR: 'seniors',
  PLUS_45: '+45',
  PLUS_55: '+55',
}

export type EntryPlayer = {
  name: string
  sex: 'M' | 'F'
  birthYear: number | null
  /** Classement déclaré par la paire. */
  declaredRanking: number | null
  /** Classement connu du club (import MOJA) ; null si le joueur est inconnu. */
  knownRanking: number | null
}

/**
 * Motifs pour lesquels une inscription doit être validée par le JAP (PJA-54) : genre et mixité,
 * catégorie d'âge, classement déclaré différent de l'import, paire plus forte que le plancher de
 * poids fixé par le JAP. Vide : la paire entre directement.
 */
export function entryIssues(
  event: {
    gender: Gender
    ageGroup: AgeGroup
    sportingYear: number
    minPairWeight?: number | null
  },
  players: readonly [EntryPlayer, EntryPlayer],
  version?: string,
): string[] {
  const issues: string[] = []
  if (!isPairAllowed(event.gender, [players[0].sex, players[1].sex]))
    issues.push(
      event.gender === 'MIXED'
        ? 'Genre : une femme et un homme en mixte'
        : `Genre : épreuve ${event.gender === 'MEN' ? 'messieurs' : 'dames'}`,
    )
  for (const p of players) {
    const group =
      p.birthYear === null ? null : ageCategory(p.birthYear, event.sportingYear, version)
    if (p.birthYear === null) {
      if (event.ageGroup !== 'SENIOR')
        issues.push(`Âge : année de naissance de ${p.name} manquante`)
    } else if (!group) issues.push(`Âge : ${p.name} trop jeune pour la compétition`)
    else if (!canEnterAgeGroup(group, event.ageGroup))
      issues.push(`Âge : ${p.name} est ${AGE_LABEL[group]}, épreuve ${AGE_LABEL[event.ageGroup]}`)
    if (p.knownRanking !== null && p.declaredRanking !== p.knownRanking)
      issues.push(
        `Classement : ${p.name} déclare ${p.declaredRanking ?? 'NC'}, import ${p.knownRanking}`,
      )
  }
  const ranks = players.map((p) => p.knownRanking ?? p.declaredRanking)
  if (event.minPairWeight && ranks.every((r) => r !== null)) {
    const weight = (ranks[0] ?? 0) + (ranks[1] ?? 0)
    if (weight < event.minPairWeight)
      issues.push(`Classement : poids ${weight}, minimum de l'épreuve ${event.minPairWeight}`)
  }
  return issues
}

/**
 * Référentiel saisi au back-office (PJA-78) : ajoute une saison ou remplace une version publiée,
 * sans redéployer. Appelé au démarrage de l'API et à chaque modification, et par l'app après lecture.
 */
export function registerRules(version: string, rules: FftRules) {
  RULES_VERSIONS[version] = { ...rules, version }
}

/** Réglages d'un format libre hors FFT (PJA-110). */
export type CustomFormatSpec = {
  /** Meilleur des 1, 3 ou 5 sets. */
  bestOf: 1 | 3 | 5
  /** Jeux par set (4 à 9). */
  games: number
  /** Jeu décisif à égalité de jeux ; sinon set à l'avantage. */
  tieBreak: boolean
  /** Dernier set remplacé par un super jeu décisif à 10 (meilleur des 3 ou 5). */
  superTieBreak: boolean
  /** Point décisif à 40-40 ; sinon avantage. */
  decidingPoint: boolean
}

/** Format libre : mêmes moteurs de score en direct et de contrôle que les formats FFT. */
export function customFormat(s: CustomFormatSpec): CustomMatchFormat {
  const games = Math.min(9, Math.max(4, Math.round(s.games)))
  const superTieBreak = s.bestOf > 1 && s.superTieBreak
  const sets = superTieBreak ? s.bestOf - 1 : s.bestOf
  const parts = [
    s.bestOf === 1 ? '1 set' : `Meilleur des ${s.bestOf} sets`,
    `à ${games} jeux`,
    s.tieBreak ? `jeu décisif à ${games}-${games}` : 'sets à l’avantage',
    superTieBreak ? 'super jeu décisif au dernier set' : '',
    s.decidingPoint ? 'point décisif' : 'avantage',
  ].filter(Boolean)
  return {
    code: 'CUSTOM',
    label: parts.join(', '),
    sets,
    gamesPerSet: games,
    tieBreakAt: s.tieBreak ? games : null,
    decidingPoint: s.decidingPoint,
    superTieBreak,
    // ponytail: estimation grossière (≈ 4,5 min par jeu joué), réglable par le JAP dans la programmation
    durationMin: Math.round((s.bestOf === 1 ? 1 : (s.bestOf + 1) / 2) * games * 1.6 * 4.5),
    restMin: 20,
  }
}
