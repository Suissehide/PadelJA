import { bracketPlacement } from './seeding'

/**
 * Moteur de tableaux (TDL, TEE, TMC). Un gabarit décrit la structure sur les places du premier tour
 * (puissance de 2) ; les exempts sont résolus à l'instanciation, selon le placement tiré
 * (exempts face aux meilleures paires). Pur : tourne sur le téléphone comme sur le serveur.
 */

export type DrawFormat = 'TDL' | 'TEE' | 'TMC'
export type Source = { slot: number } | { winnerOf: string } | { loserOf: string }
export type TemplateMatch = {
  id: string
  /** 1 = premier tour. */
  round: number
  /** Tableau principal « 1-N » ou de classement « 5-8 »… (TMC). */
  section: string
  a: Source
  b: Source
  /** Rang du vainqueur / du perdant quand ce match le fixe (en TDL, rang partagé du tour). */
  winnerPlace?: number
  loserPlace?: number
}
export type DrawTemplate = {
  id: string
  format: DrawFormat
  size: number
  version: number
  matches: TemplateMatch[]
}

export const DRAW_ENGINE_VERSION = 1
export const MIN_TEAMS = 4
export const MAX_TEAMS = 64

export const drawSize = (teams: number) => 2 ** Math.ceil(Math.log2(Math.max(2, teams)))

const roundName = (size: number) =>
  size === 2
    ? 'Finale'
    : size === 4
      ? 'Demi-finales'
      : size === 8
        ? 'Quarts de finale'
        : `1/${size / 2}e de finale`

/** Gabarit d'un tableau de `size` places. TEE = TDL dont les têtes de série entrent plus tard (exempts). */
export function drawTemplate(format: DrawFormat, size: number): DrawTemplate {
  if (size < 2 || size & (size - 1)) throw new Error(`Taille de tableau invalide : ${size}`)
  const matches: TemplateMatch[] = []

  /** Tableau à élimination sur `entrants` ; en TMC, les perdants de chaque tour jouent leur propre tableau. */
  const build = (entrants: Source[], round: number, firstPlace: number, prefix: string) => {
    const n = entrants.length
    const section = `${firstPlace}-${firstPlace + n - 1}`
    if (n === 1) return
    const ids: string[] = []
    for (let i = 0; i < n; i += 2) {
      const id = `${prefix}${round}.${i / 2 + 1}`
      ids.push(id)
      const m: TemplateMatch = {
        id,
        round,
        section,
        a: entrants[i] as Source,
        b: entrants[i + 1] as Source,
      }
      if (n === 2) {
        m.winnerPlace = firstPlace
        m.loserPlace = firstPlace + 1
      } else if (format !== 'TMC') m.loserPlace = firstPlace + n / 2
      matches.push(m)
    }
    build(
      ids.map((id) => ({ winnerOf: id })),
      round + 1,
      firstPlace,
      prefix,
    )
    if (format === 'TMC')
      build(
        ids.map((id) => ({ loserOf: id })),
        round + 1,
        firstPlace + n / 2,
        `C${firstPlace + n / 2}-`,
      )
  }
  build(
    Array.from({ length: size }, (_, slot) => ({ slot })),
    1,
    1,
    'T',
  )
  matches.sort((x, y) => x.round - y.round)
  return { id: `${format}-${size}`, format, size, version: DRAW_ENGINE_VERSION, matches }
}

/** Libellé du tour d'un match du tableau principal. */
export const roundLabel = (t: DrawTemplate, m: TemplateMatch) =>
  m.section.startsWith('1-') ? roundName(t.size / 2 ** (m.round - 1)) : `Classement ${m.section}`

/** Défauts d'un gabarit : places non utilisées, renvois orphelins ou en boucle, résultats sans suite. */
export function validateTemplate(t: DrawTemplate): string[] {
  const errors: string[] = []
  const byId = new Map(t.matches.map((m) => [m.id, m]))
  const slots = new Set<number>()
  const used = new Map<string, number>()
  for (const m of t.matches)
    for (const s of [m.a, m.b]) {
      if ('slot' in s) {
        if (slots.has(s.slot)) errors.push(`Place ${s.slot + 1} utilisée deux fois`)
        slots.add(s.slot)
        continue
      }
      const ref = 'winnerOf' in s ? `W:${s.winnerOf}` : `L:${s.loserOf}`
      const from = byId.get('winnerOf' in s ? s.winnerOf : s.loserOf)
      if (!from) errors.push(`${m.id} : renvoi vers un match inconnu`)
      else if (from.round >= m.round)
        errors.push(`${m.id} : boucle ou renvoi vers un tour non antérieur`)
      used.set(ref, (used.get(ref) ?? 0) + 1)
    }
  for (let i = 0; i < t.size; i++) if (!slots.has(i)) errors.push(`Place ${i + 1} non attribuée`)
  for (const [ref, n] of used) if (n > 1) errors.push(`${ref} renvoyé ${n} fois`)
  for (const m of t.matches) {
    if (!used.has(`W:${m.id}`) && m.winnerPlace === undefined)
      errors.push(`${m.id} : vainqueur sans suite`)
    if (!used.has(`L:${m.id}`) && m.loserPlace === undefined)
      errors.push(`${m.id} : perdant sans suite`)
  }
  return errors
}

// ---------- Instanciation et simulation ----------

type Value<T> = { team: T } | { bye: true } | { pending: string; side: 'winner' | 'loser' }
export type PlayedMatch<T> = { id: string; round: number; section: string; a: T; b: T; winner: T }

/**
 * Joue un tableau avec un placement donné (null = exempt) et une fonction qui désigne le vainqueur.
 * Les matchs contre un exempt ne sont pas joués. Renvoie les matchs joués et le rang de chaque paire.
 */
export function playDraw<T>(
  t: DrawTemplate,
  placement: readonly (T | null)[],
  pick: (a: T, b: T, m: TemplateMatch) => T,
) {
  const results = new Map<string, { winner: Value<T>; loser: Value<T> }>()
  const played: PlayedMatch<T>[] = []
  const places = new Map<T, number>()
  const resolve = (s: Source): Value<T> => {
    if ('slot' in s) {
      const team = placement[s.slot]
      return team == null ? { bye: true } : { team }
    }
    const r = results.get('winnerOf' in s ? s.winnerOf : s.loserOf)
    if (!r) throw new Error('Match joué avant ses entrants')
    return 'winnerOf' in s ? r.winner : r.loser
  }
  for (const m of t.matches) {
    const a = resolve(m.a)
    const b = resolve(m.b)
    let winner: Value<T>
    let loser: Value<T>
    if ('team' in a && 'team' in b) {
      const w = pick(a.team, b.team, m)
      winner = { team: w }
      loser = { team: w === a.team ? b.team : a.team }
      played.push({ id: m.id, round: m.round, section: m.section, a: a.team, b: b.team, winner: w })
    } else {
      winner = 'team' in a ? a : b
      loser = { bye: true }
    }
    results.set(m.id, { winner, loser })
    if (m.winnerPlace !== undefined && 'team' in winner) places.set(winner.team, m.winnerPlace)
    if (m.loserPlace !== undefined && 'team' in loser) places.set(loser.team, m.loserPlace)
  }
  // Exempts : un match de classement contre personne laisse un trou ; on resserre les rangs 1 à N
  if (t.format === 'TMC')
    [...places.entries()]
      .sort((x, y) => x[1] - y[1])
      .forEach(([team], i) => {
        places.set(team, i + 1)
      })
  return { played, places }
}

/** Nombre minimal de matchs joués par une paire (simulation, favori gagnant). */
export function minMatchesPerTeam(t: DrawTemplate, teams: number) {
  const ids = Array.from({ length: teams }, (_, i) => i + 1)
  const { played } = playDraw(t, bracketPlacement(ids, t.size, 'relecture'), (a, b) =>
    Math.min(a, b),
  )
  const count = new Map(ids.map((id) => [id, 0]))
  for (const m of played) for (const team of [m.a, m.b]) count.set(team, (count.get(team) ?? 0) + 1)
  return Math.min(...count.values())
}

/** Ce qu'il faut garder d'un tableau généré pour le rejouer à l'identique. */
export type SerializedDraw = {
  template: string
  version: number
  seed: string
  placement: (string | null)[]
}

/** Génère un tableau : gabarit adapté au nombre de paires et placement tiré avec la graine. */
export function generateDraw(format: DrawFormat, orderedIds: readonly string[], seed: string) {
  if (orderedIds.length < MIN_TEAMS || orderedIds.length > MAX_TEAMS)
    throw new Error(`Un tableau compte de ${MIN_TEAMS} à ${MAX_TEAMS} paires`)
  const template = drawTemplate(format, drawSize(orderedIds.length))
  const placement = bracketPlacement(orderedIds, template.size, seed)
  const serialized: SerializedDraw = {
    template: template.id,
    version: template.version,
    seed,
    placement,
  }
  return { template, placement, serialized }
}

/**
 * Contrôle avant tirage (PJA-117) : nombre de matchs garantis à chaque paire par le format du tableau,
 * comparé au minimum du règlement pour le format de match. Vide : conforme.
 */
export function bracketFormatIssues(
  format: DrawFormat,
  teams: number,
  minMatches: number,
): string[] {
  const guaranteed = minMatchesPerTeam(drawTemplate(format, drawSize(teams)), teams)
  return guaranteed < minMatches
    ? [
        `${format} à ${teams} paires : ${guaranteed} match${guaranteed > 1 ? 's' : ''} garanti${guaranteed > 1 ? 's' : ''} par paire, le règlement en demande ${minMatches}`,
      ]
    : []
}
