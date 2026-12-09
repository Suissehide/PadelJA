import { drawSize, drawTemplate, playDraw } from './draws'
import { poolCount, poolRounds, poolsToBracket } from './pools'
import { playQualifying, qualifyingFormats } from './qualifying'
import { getMatchFormat, minMatchesPerPair, minRest } from './rules'
import { bracketPlacement, poolPlacement } from './seeding'
import type { MatchFormatCode } from './types'

/**
 * Suggestion de formule : pour N paires, P pistes et une fenêtre horaire, liste les formules
 * possibles avec la durée estimée par simulation (favori gagnant, durées et repos FFT).
 */
export type FormatKind = 'TMC' | 'TDL' | 'POOLS' | 'POOLS_TMC' | 'QUALIF_TMC'
export type FormatSuggestion = {
  id: string
  kind: FormatKind
  label: string
  matches: number
  /** Matchs garantis à chaque paire. */
  minMatches: number
  /** Minimum exigé par le guide pour le format de match (3 ou 5). */
  meetsMinimum: boolean
  /** Durée estimée du premier au dernier match, en minutes. */
  durationMin: number
  fits: boolean
}
export type SuggestInput = {
  teams: number
  courts: number
  /** Minutes disponibles (fenêtre horaire du club sur la journée). */
  windowMin: number
  matchFormat: MatchFormatCode
  /** Durée d'un match si le JAP l'a réglée ; sinon durée par défaut du référentiel. */
  matchDurationMin?: number
}

type Pair = { a: string; b: string }
const best = (a: string, b: string) => (Number(a.slice(1)) < Number(b.slice(1)) ? a : b)

/** Placement glouton : chaque match commence dès qu'une piste est libre et que ses deux paires sont reposées. */
export function estimateDuration(
  sequence: readonly Pair[],
  courts: number,
  duration: number,
  rest: number,
) {
  const free = Array<number>(courts).fill(0)
  const ready = new Map<string, number>()
  let end = 0
  for (const m of sequence) {
    const c = free.indexOf(Math.min(...free))
    const start = Math.max(free[c] as number, ready.get(m.a) ?? 0, ready.get(m.b) ?? 0)
    const finish = start + duration
    free[c] = finish
    ready.set(m.a, finish + rest)
    ready.set(m.b, finish + rest)
    end = Math.max(end, finish)
  }
  return end
}

function minPerTeam(ids: string[], sequence: Pair[]) {
  const n = new Map(ids.map((t) => [t, 0]))
  for (const m of sequence) for (const t of [m.a, m.b]) n.set(t, (n.get(t) ?? 0) + 1)
  return Math.min(...n.values())
}

function poolSequence(pools: string[][]): Pair[] {
  // Tours de poule entrelacés : tour 1 de toutes les poules, puis tour 2…
  const rounds = pools.map((p) =>
    poolRounds(p.length).map((r) => r.map(([i, j]) => ({ a: p[i] as string, b: p[j] as string }))),
  )
  const out: Pair[] = []
  for (let r = 0; r < Math.max(...rounds.map((x) => x.length)); r++)
    for (const p of rounds) out.push(...(p[r] ?? []))
  return out
}

export function suggestFormats(input: SuggestInput): FormatSuggestion[] {
  const { teams, courts, windowMin, matchFormat } = input
  const ids = Array.from({ length: teams }, (_, i) => `p${i + 1}`)
  const duration = input.matchDurationMin ?? getMatchFormat(matchFormat).durationMin
  const rest = minRest(matchFormat)
  const required = minMatchesPerPair(matchFormat)
  const out: FormatSuggestion[] = []
  const add = (id: string, kind: FormatKind, label: string, sequence: Pair[]) => {
    const durationMin = estimateDuration(sequence, courts, duration, rest)
    const minMatches = minPerTeam(ids, sequence)
    out.push({
      id,
      kind,
      label,
      matches: sequence.length,
      minMatches,
      meetsMinimum: minMatches >= required,
      durationMin,
      fits: durationMin <= windowMin,
    })
  }

  if (teams >= 4 && teams <= 48)
    for (const format of ['TMC', 'TDL'] as const) {
      const size = drawSize(teams)
      const { played } = playDraw(
        drawTemplate(format, size),
        bracketPlacement(ids, size, 'suggestion'),
        best,
      )
      add(
        `${format}-${size}`,
        format,
        `${format === 'TMC' ? 'Tableau multi-chances' : 'Tableau à élimination'} de ${size}`,
        played,
      )
    }

  if (teams >= 3) {
    const pools = poolPlacement(ids, poolCount(teams), 'serpentine', 'suggestion')
    const sizes = pools.map((p) => p.length).join('+')
    const seq = poolSequence(pools)
    add(`POOLS-${sizes}`, 'POOLS', `Poules (${sizes})`, seq)
    if (pools.length >= 2) {
      // Les 2 premiers de chaque poule (favoris) en tableau final multi-chances
      const placement = poolsToBracket(
        pools.map((p) => p.slice(0, 2)),
        2,
      )
      const { played } = playDraw(drawTemplate('TMC', placement.length), placement, best)
      add(
        `POOLS_TMC-${sizes}`,
        'POOLS_TMC',
        `Poules (${sizes}) + tableau final de ${placement.length}`,
        [...seq, ...played],
      )
    }
  }

  for (const f of qualifyingFormats(teams)) {
    const { sequence } = playQualifying(f, ids, 'suggestion', best)
    add(
      `QUALIF-${f.finalSize}-${f.qualifiers}-${f.sectionSize}`,
      'QUALIF_TMC',
      `Qualif (${f.qualifiers} sections de ${f.sectionSize}) + final de ${f.finalSize}`,
      sequence,
    )
  }
  return out
}
