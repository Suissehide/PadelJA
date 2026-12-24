import { describe, expect, it } from 'vitest'
import { type DrawFormat, generateDraw } from './draws'
import {
  type PoolResult,
  poolCount,
  poolRounds,
  poolStandings,
  poolsToBracket,
  type Standing,
} from './pools'
import { type DrawRow, drawPlaces, isDecided, resolveDraw, type Walkover } from './progress'
import { finalRanking } from './ranking'
import { MATCH_FORMATS } from './rules'
import { completeSets, forfeitSets, validateScore } from './score'
import { bracketPlacement, poolPlacement, rng } from './seeding'
import type { MatchFormatCode } from './types'

/**
 * Tournois générés (reproductibles : la graine est dans le nom du cas). On vérifie des propriétés que tout
 * tableau doit respecter, quels que soient les résultats, les absences et les effectifs.
 */
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)
const range = (n: number) => ids(n).map((_, i) => i + 1)
const blank = (): DrawRow => ({
  status: 'PENDING',
  teamA: null,
  teamB: null,
  winner: null,
  walkover: null,
})
const wo = (justified: boolean, kind: Walkover['kind'] = 'WALKOVER'): Walkover => ({
  kind,
  justified,
})

type Chaos = { absent: number; unjustified: number; retired: number; notPlayed: number }
const CALM: Chaos = { absent: 0, unjustified: 0, retired: 0, notPlayed: 0 }

function start(format: DrawFormat, n: number, seed: string) {
  const { template, placement } = generateDraw(format, ids(n), seed)
  const rows = new Map(template.matches.map((m) => [m.id, blank()]))
  return { template, placement, rows }
}

/** Joue un tableau jusqu'au bout, dans un ordre de matchs tiré au sort. */
function playOut(
  format: DrawFormat,
  n: number,
  seed: string,
  chaos: Chaos,
  forfeits = new Map<string, { justified: boolean }>(),
) {
  const random = rng(seed)
  const { template, placement, rows: first } = start(format, n, seed)
  let rows = resolveDraw(template, placement, first, forfeits).rows
  for (let guard = 0; guard < 1000; guard++) {
    const ready = [...rows].filter(([, r]) => r.status === 'READY')
    const pick = ready[Math.floor(random() * ready.length)]
    if (!pick) break
    const [id, r] = pick
    const winner = random() < 0.5 ? r.teamA : r.teamB
    const x = random()
    const { absent, unjustified, retired, notPlayed } = chaos
    const next: DrawRow =
      x < absent
        ? { ...r, status: 'WALKOVER', winner, walkover: wo(true) }
        : x < absent + unjustified
          ? { ...r, status: 'WALKOVER', winner, walkover: wo(false) }
          : x < absent + unjustified + retired
            ? { ...r, status: 'WALKOVER', winner, walkover: wo(true, 'RETIREMENT') }
            : x < absent + unjustified + retired + notPlayed
              ? { ...r, status: 'NOT_PLAYED', winner: null }
              : { ...r, status: 'FINISHED', winner }
    const step = resolveDraw(template, placement, new Map(rows).set(id, next), forfeits)
    expect(step.conflict).toBeNull()
    rows = step.rows
  }
  return { template, placement, rows, places: drawPlaces(template, placement, rows, { forfeits }) }
}

const SIZES = Array.from({ length: 61 }, (_, i) => i + 4)

describe('tableaux générés, de 4 à 64 paires', () => {
  it.each(SIZES)('TMC à %i paires : rangs de 1 à N sans trou ni doublon', (n) => {
    for (let k = 0; k < 4; k++) {
      const { rows, places } = playOut('TMC', n, `tmc:${n}:${k}`, CALM)
      expect([...rows.values()].some((r) => r.status === 'PENDING')).toBe(false)
      expect([...places.values()].sort((a, b) => a - b)).toEqual(range(n))
    }
  })

  it.each(SIZES)('TDL à %i paires : N − 1 matchs, un vainqueur, rangs partagés par tour', (n) => {
    for (const format of ['TDL', 'TEE'] as const) {
      const { rows, places } = playOut(format, n, `${format}:${n}`, CALM)
      expect([...rows.values()].filter((r) => r.status === 'FINISHED')).toHaveLength(n - 1)
      const ranking = finalRanking({
        bracket: [...places].map(([team, place]) => ({ team, place })),
        elimination: true,
        pools: [],
        pairs: n,
        category: 'P100',
      })
      expect(ranking).toHaveLength(n)
      // Chaque groupe commence juste après le précédent : aucun rang perdu
      for (const r of ranking)
        expect(ranking.filter((x) => x.from < r.from)).toHaveLength(r.from - 1)
    }
  })

  it.each(SIZES)('absences, abandons, matchs non joués à %i paires : tout le monde classé', (n) => {
    const chaos = { absent: 0.08, unjustified: 0.08, retired: 0.08, notPlayed: 0.04 }
    for (const format of ['TMC', 'TDL'] as const)
      for (let k = 0; k < 4; k++) {
        const seed = `chaos:${format}:${n}:${k}`
        const { template, placement, rows, places } = playOut(format, n, seed, chaos)
        expect([...rows.values()].some((r) => ['PENDING', 'READY'].includes(r.status))).toBe(false)
        expect(new Set(places.keys())).toEqual(new Set(ids(n)))
        for (const p of places.values()) expect(p >= 1 && p <= n).toBe(true)
        // Recalculer sans rien changer ne change rien
        expect(resolveDraw(template, placement, rows, new Map()).rows).toEqual(rows)
        const final = template.matches.find((m) => m.winnerPlace === 1)
        const champion = rows.get(final?.id ?? '')?.winner
        if (champion) expect(places.get(champion)).toBe(1)
        for (const category of ['P25', 'P250', 'P1000'])
          for (const r of finalRanking({
            bracket: [...places].map(([team, place]) => ({ team, place })),
            elimination: format !== 'TMC',
            pools: [],
            pairs: n,
            category,
          }))
            expect(r.points).toBeGreaterThanOrEqual(0)
      }
  })

  it.each(SIZES)(
    'forfaits avant le premier match à %i paires : adversaires qualifiés, rangs bas',
    (n) => {
      const random = rng(`forfaits:${n}`)
      const out = new Map(
        ids(n)
          .filter(() => random() < 0.15)
          .map((t) => [t, { justified: false }]),
      )
      const { rows, places } = playOut('TMC', n, `forfaits:${n}`, CALM, out)
      for (const r of rows.values())
        if (r.status === 'FINISHED')
          expect(out.has(r.teamA ?? '') || out.has(r.teamB ?? '')).toBe(false)
      for (const t of out.keys()) {
        const mine = [...rows.values()].filter((r) => r.teamA === t || r.teamB === t)
        expect(mine.every((r) => r.status === 'WALKOVER' || r.status === 'NOT_PLAYED')).toBe(true)
      }
      if (out.size < n - 1)
        expect(out.has([...places].find(([, p]) => p === 1)?.[0] ?? '')).toBe(false)
    },
  )
})

describe('W.O. non justifié (guide 2027, p. 55 et 56)', () => {
  /** Tous les favoris gagnent, sauf l'absence demandée sur un match de la section et du rang donnés. */
  const absence = (
    n: number,
    section: string,
    justified: boolean,
    options: { lenientClassification?: boolean } = {},
  ) => {
    const { template, placement, rows: first } = start('TMC', n, 'wo')
    const num = (t: string | null) => Number(t?.slice(1))
    let rows = resolveDraw(template, placement, first, new Map()).rows
    let absent = ''
    for (const m of template.matches) {
      const r = rows.get(m.id) as DrawRow
      if (r.status !== 'READY') continue
      const winner = num(r.teamA) < num(r.teamB) ? r.teamA : r.teamB
      const here = !absent && m.section === section
      if (here) absent = (winner === r.teamA ? r.teamB : r.teamA) as string
      rows = resolveDraw(
        template,
        placement,
        new Map(rows).set(m.id, {
          ...r,
          winner,
          status: here ? 'WALKOVER' : 'FINISHED',
          walkover: here ? wo(justified) : null,
        }),
        new Map(),
      ).rows
    }
    const places = drawPlaces(template, placement, rows, options)
    expect([...places.values()].sort((a, b) => a - b)).toEqual(range(n))
    return { place: places.get(absent), rows, absent }
  }

  it('quart de finale : rang 16, comme l’exemple du guide, sans match de classement', () => {
    const { place, rows, absent } = absence(32, '1-8', false)
    expect(place).toBe(16)
    const after = [...rows.values()].filter((r) => r.walkover?.auto)
    expect(after.length).toBeGreaterThan(0)
    expect(after.every((r) => r.winner !== absent)).toBe(true)
  })
  it('quart de finale justifié : elle continue et prend son rang final', () => {
    expect(absence(32, '1-8', true).place).toBeLessThanOrEqual(8)
  })
  it('premier tour : dernier rang ; avec des exempts aussi', () => {
    expect(absence(16, '1-16', false).place).toBe(16)
    expect(absence(11, '1-8', false).place).toBe(11)
  })
  it('match de classement : dernier du tour avec 3 matchs joués, dernier du tableau sinon', () => {
    // À 32 paires, la section 5-6 est le 5e match ; la section 17-32 est le 2e
    expect(absence(32, '5-6', false).place).toBe(6)
    expect(absence(32, '17-32', false).place).toBe(32)
    // Battue en quart d'un P1000 : le match de classement n'est pas sanctionné
    expect(absence(8, '5-8', false, { lenientClassification: true }).place).toBe(8)
    expect(absence(16, '9-16', false, { lenientClassification: true }).place).toBeLessThan(17)
  })
  it('TDL : la paire absente en quart rejoint les perdants du tour précédent', () => {
    const { template, placement, rows: first } = start('TDL', 16, 'wo')
    let rows = resolveDraw(template, placement, first, new Map()).rows
    let absent = ''
    for (const m of template.matches) {
      const r = rows.get(m.id) as DrawRow
      const here = m.section === '1-8' && !absent
      if (here) absent = r.teamB as string
      rows = resolveDraw(
        template,
        placement,
        new Map(rows).set(m.id, {
          ...r,
          winner: r.teamA,
          status: here ? 'WALKOVER' : 'FINISHED',
          walkover: here ? wo(false) : null,
        }),
        new Map(),
      ).rows
    }
    expect(drawPlaces(template, placement, rows).get(absent)).toBe(9)
  })
})

describe('corrections pendant le tableau', () => {
  it('changer un vainqueur : refusé si la suite est jouée, sinon la suite est recalculée', () => {
    let refused = 0
    let accepted = 0
    for (let k = 0; k < 200; k++) {
      const random = rng(`correction:${k}`)
      const n = 4 + Math.floor(random() * 29)
      const { template, placement, rows: first } = start('TMC', n, `c${k}`)
      let rows = resolveDraw(template, placement, first, new Map()).rows
      const steps = 1 + Math.floor(random() * template.matches.length)
      for (let i = 0; i < steps; i++) {
        const ready = [...rows].filter(([, r]) => r.status === 'READY')
        const pick = ready[Math.floor(random() * ready.length)]
        if (!pick) break
        const winner = random() < 0.5 ? pick[1].teamA : pick[1].teamB
        const next = new Map(rows).set(pick[0], { ...pick[1], status: 'FINISHED', winner })
        rows = resolveDraw(template, placement, next, new Map()).rows
      }
      const done = [...rows].filter(([, r]) => r.status === 'FINISHED')
      const [id, r] = done[Math.floor(random() * done.length)] as [string, DrawRow]
      const other = r.winner === r.teamA ? r.teamB : r.teamA
      const after = template.matches.filter((m) =>
        [m.a, m.b].some(
          (s) => ('winnerOf' in s ? s.winnerOf : 'loserOf' in s ? s.loserOf : '') === id,
        ),
      )
      const played = after.some((m) => isDecided(rows.get(m.id) as DrawRow))
      const fixed = resolveDraw(
        template,
        placement,
        new Map(rows).set(id, { ...r, winner: other }),
        new Map(),
      )
      // Une suite franchie par exempt peut porter plus loin un match joué : le refus reste alors juste
      if (played) expect(fixed.conflict).not.toBeNull()
      if (fixed.conflict) refused++
      else {
        accepted++
        for (const m of after) {
          const now = fixed.rows.get(m.id) as DrawRow
          expect([now.teamA, now.teamB]).toContain(
            'winnerOf' in m.a && m.a.winnerOf === id
              ? other
              : 'winnerOf' in m.b && m.b.winnerOf === id
                ? other
                : r.winner,
          )
        }
      }
    }
    expect(refused).toBeGreaterThan(20)
    expect(accepted).toBeGreaterThan(20)
  })

  it('un W.O. automatique ne bloque pas la correction du match d’avant', () => {
    const { template, placement, rows: first } = start('TMC', 8, 'auto')
    const [m1, m2] = template.matches as [
      (typeof template.matches)[0],
      (typeof template.matches)[0],
    ]
    let rows = resolveDraw(template, placement, first, new Map()).rows
    const out = new Map([[rows.get(m1.id)?.teamA as string, { justified: true }]])
    rows = resolveDraw(template, placement, rows, out).rows
    const r = rows.get(m2.id) as DrawRow
    const play = (winner: string | null) =>
      resolveDraw(
        template,
        placement,
        new Map(rows).set(m2.id, { ...r, status: 'FINISHED', winner }),
        out,
      )
    rows = play(r.teamA).rows
    expect([...rows.values()].filter((x) => x.walkover?.auto)).toHaveLength(2)
    expect(play(r.teamB).conflict).toBeNull()
  })
})

/** Classement de poule réécrit d'une autre façon (tri par comparaison) pour contrôler le moteur. */
function oracle(
  teams: string[],
  results: PoolResult<string>[],
  format: MatchFormatCode,
  out: Set<string>,
) {
  const zero = forfeitSets(format)
  const line = (t: string, among: string[]) => {
    let points = 0
    let sets = 0
    let games = 0
    for (const r of results) {
      if (![r.a, r.b].includes(t) || !among.includes(r.a) || !among.includes(r.b)) continue
      const foe = r.a === t ? r.b : r.a
      const lost = out.has(t) || (!out.has(foe) && r.winner !== t)
      const nobody = (out.has(t) && out.has(foe)) || r.winner === null
      const absent = out.has(t) || out.has(foe) || r.outcome === 'WALKOVER' || nobody
      points += !lost ? 2 : absent ? -2 : r.outcome === 'DISQUALIFIED' ? -1 : 1
      if (nobody) continue
      const score = absent
        ? zero.map((s) => (lost ? [s.b, s.a] : [s.a, s.b]))
        : r.sets.map((s) => (r.a === t ? [s.a, s.b] : [s.b, s.a]))
      for (const [x = 0, y = 0] of score) {
        sets += x > y ? 1 : -1
        games += x - y
      }
    }
    return { points, sets, games }
  }
  const key = (t: string) => {
    const { points, sets, games } = line(t, teams)
    return [out.has(t) ? 0 : 1, points, sets, games]
  }
  const same = (x: number[], y: number[]) => x.every((v, i) => v === y[i])
  return (x: string, y: string) => {
    const [kx, ky] = [key(x), key(y)]
    for (let i = 0; i < 4; i++) if (kx[i] !== ky[i]) return (ky[i] ?? 0) - (kx[i] ?? 0)
    const tied = teams.filter((t) => same(key(t), kx))
    const [hx, hy] = [line(x, tied), line(y, tied)]
    // Au-delà (sous-groupe encore à égalité), l'ordre dépend d'une nouvelle confrontation ou du tirage
    return hy.sets - hx.sets
  }
}

/** Score valide au hasard pour un format, gagné par `winner`. */
function randomScore(format: MatchFormatCode, winner: 'a' | 'b', random: () => number) {
  const values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  for (;;) {
    const sets = Array.from({ length: 1 + Math.floor(random() * 3) }, () => ({
      a: values[Math.floor(random() * 11)] as number,
      b: values[Math.floor(random() * 11)] as number,
    }))
    const check = validateScore(format, sets)
    if (check.ok && check.winner === winner) return check.rankingSets
  }
}

const POOL_CASES = Array.from({ length: 300 }, (_, k) => k)

describe('poules générées', () => {
  it.each(POOL_CASES)('poule n° %i : classement conforme au guide', (k) => {
    const random = rng(`poule:${k}`)
    const teams = ids(3 + (k % 3))
    const format = MATCH_FORMATS[k % MATCH_FORMATS.length] as MatchFormatCode
    // Une poule sur trois avec des scores tous identiques : égalités à 3 garanties
    const flat = k % 3 === 0
    const out = new Set(k % 5 === 0 ? [teams[Math.floor(random() * teams.length)] as string] : [])
    const results = poolRounds(teams.length)
      .flat()
      .map(([i, j]): PoolResult<string> => {
        const [a, b] = [teams[i] as string, teams[j] as string]
        const side = random() < 0.5 ? 'a' : 'b'
        const x = random()
        const outcome = flat || x > 0.15 ? 'PLAYED' : x > 0.05 ? 'WALKOVER' : 'DISQUALIFIED'
        return {
          a,
          b,
          winner: side === 'a' ? a : b,
          outcome,
          sets:
            outcome === 'WALKOVER'
              ? []
              : flat
                ? completeSets(format, [], side)
                : randomScore(format, side, random),
        }
      })
    const standings = poolStandings(teams, results, `s${k}`, { format, out })
    expect(standings.map((s) => s.rank)).toEqual(range(teams.length))
    expect(new Set(standings.map((s) => s.team))).toEqual(new Set(teams))
    const compare = oracle(teams, results, format, out)
    for (let i = 1; i < standings.length; i++)
      expect(
        compare(
          (standings[i - 1] as Standing<string>).team,
          (standings[i] as Standing<string>).team,
        ),
      ).toBeLessThanOrEqual(0)
    if (out.size) expect(out.has(standings.at(-1)?.team ?? '')).toBe(true)
    // L'ordre de saisie des matchs et des paires ne change rien
    expect(
      poolStandings(teams, [...results].reverse(), `s${k}`, { format, out }).map((s) => s.team),
    ).toEqual(standings.map((s) => s.team))
  })

  it('absente sans justification après un match gagné : dernière, et son adversaire récupère la victoire', () => {
    const s = poolStandings(
      ['A', 'B', 'C'],
      [
        { a: 'A', b: 'B', winner: 'A', sets: [{ a: 9, b: 0 }] },
        { a: 'A', b: 'C', winner: 'C', sets: [], outcome: 'WALKOVER' },
        { a: 'B', b: 'C', winner: 'B', sets: [{ a: 9, b: 7 }] },
      ],
      's',
      { format: 'D2', out: new Set(['A']) },
    )
    expect(s.map((x) => [x.team, x.points, x.gameDiff])).toEqual([
      ['B', 4, 11],
      ['C', 3, 7],
      ['A', -4, -18],
    ])
  })

  it('deux paires absentes l’une contre l’autre : −2 pour chacune', () => {
    const s = poolStandings(['A', 'B'], [{ a: 'A', b: 'B', winner: null, sets: [] }], 's')
    expect(s.map((x) => x.points)).toEqual([-2, -2])
  })
})

describe('sortie de poules vers le tableau final', () => {
  it.each(Array.from({ length: 62 }, (_, i) => i + 6))('%i paires', (n) => {
    for (let k = 0; k < 5; k++) {
      const pools = poolPlacement(ids(n), poolCount(n), 'serpentine', `${n}`)
      const draw = poolsToBracket(pools, 2, `s${k}`)
      const half = (t: string | undefined) => (draw.indexOf(t ?? '') < draw.length / 2 ? 0 : 1)
      const entered = draw.filter((t) => t !== null)
      expect(new Set(entered).size).toBe(pools.length * 2)
      expect(entered).toHaveLength(pools.length * 2)
      expect(draw.at(-1)).toBe(pools[0]?.[0])
      expect(draw[0]).toBe(pools[1]?.[0])
      for (const p of pools) expect(half(p[0])).not.toBe(half(p[1]))
      // Exempts : toujours face à une paire, et d'abord aux 1ers de poule
      const free = draw.flatMap((t, s) => (t === null ? [draw[s ^ 1] ?? null] : []))
      expect(free).not.toContain(null)
      const firsts = pools.map((p) => p[0] as string)
      expect(new Set(free)).toEqual(
        new Set([...firsts, ...pools.map((p) => p[1] as string).reverse()].slice(0, free.length)),
      )
    }
  })
})

describe('placement direct', () => {
  it.each(SIZES)('%i paires : têtes de série aux extrémités, exempts aux meilleures', (n) => {
    for (let k = 0; k < 5; k++) {
      const size = 2 ** Math.ceil(Math.log2(n))
      const draw = bracketPlacement(ids(n), size, `s${k}`)
      expect(draw.at(-1)).toBe('p1')
      expect(draw[0]).toBe('p2')
      expect(new Set(draw.filter(Boolean)).size).toBe(n)
      const free = draw.flatMap((t, s) => (t === null ? [draw[s ^ 1]] : []))
      expect(new Set(free)).toEqual(new Set(ids(size - n)))
      // Les 4 premières ne se croisent pas avant les demies, les 8 premières avant les quarts
      for (const top of [4, 8])
        if (n >= top) {
          const zone = ids(top).map((t) => Math.floor((draw.indexOf(t) * top) / size))
          expect(new Set(zone).size).toBe(top)
        }
    }
  })
})

describe('scores forfaitaires et abandons', () => {
  it('score forfaitaire selon le format', () => {
    const f = (c: MatchFormatCode) =>
      forfeitSets(c)
        .map((s) => `${s.a}-${s.b}`)
        .join(' ')
    expect(MATCH_FORMATS.map(f)).toEqual([
      '6-0 6-0',
      '6-0 6-0',
      '6-0 6-0',
      '6-0 6-0',
      '4-0 4-0',
      '4-0 4-0',
      '9-0',
      '9-0',
      '1-0',
      '4-0',
    ])
  })
  it('abandon : le vainqueur termine le match, même mené', () => {
    const f = (c: MatchFormatCode, sets: [number, number][], w: 'a' | 'b') =>
      completeSets(
        c,
        sets.map(([a, b]) => ({ a, b })),
        w,
      )
        .map((s) => `${s.a}-${s.b}`)
        .join(' ')
    expect(f('B2', [[3, 2]], 'b')).toBe('3-6 0-6')
    expect(
      f(
        'B2',
        [
          [6, 4],
          [5, 5],
        ],
        'b',
      ),
    ).toBe('6-4 5-7 0-1')
    expect(
      f(
        'B1',
        [
          [4, 6],
          [6, 6],
        ],
        'b',
      ),
    ).toBe('4-6 6-7')
    expect(f('C1', [[4, 4]], 'a')).toBe('5-4 4-0')
    expect(f('D2', [[8, 8]], 'a')).toBe('9-8')
    expect(f('D2', [[7, 3]], 'b')).toBe('7-9')
    expect(
      f(
        'A1',
        [
          [6, 1],
          [1, 6],
          [2, 0],
        ],
        'b',
      ),
    ).toBe('6-1 1-6 2-6')
    expect(f('E', [[7, 3]], 'b')).toBe('0-1')
  })
  it('un abandon complété est toujours un score gagné par le vainqueur', () => {
    const random = rng('abandons')
    for (let k = 0; k < 1000; k++) {
      const format = MATCH_FORMATS[k % MATCH_FORMATS.length] as MatchFormatCode
      const winner = random() < 0.5 ? 'a' : 'b'
      const partial = Array.from({ length: Math.floor(random() * 3) }, () => ({
        a: Math.floor(random() * 7),
        b: Math.floor(random() * 7),
      }))
      const sets = completeSets(format, partial, winner)
      const won = sets.filter((s) => (winner === 'a' ? s.a > s.b : s.b > s.a)).length
      expect(won).toBeGreaterThan(sets.length - won)
    }
  })
})
