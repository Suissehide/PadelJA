/** PJA-81 : heuristique sur de gros tournois (poules de 4 + tableau), écart à une borne basse. `npx tsx bench/large-tournaments.ts` */
import { schedule } from '../src/schedule'
import type { ScheduleInput } from '../src/types'

type M = ScheduleInput['matches'][number]
const m = (id: string, teams: string[], extra: Partial<M> = {}): M => ({
  id,
  teams,
  durationMin: 60,
  restMin: 30,
  ...extra,
})
const PAIRS: [number, number][] = [
  [0, 1],
  [2, 3],
  [0, 2],
  [1, 3],
  [0, 3],
  [1, 2],
]

function tournament(pools: number, bracket: number) {
  const matches: M[] = []
  for (let p = 0; p < pools; p++)
    for (const [a, b] of PAIRS)
      matches.push(
        m(`p${p}-${a}${b}`, [`t${p * 4 + a}`, `t${p * 4 + b}`], { durationMin: 45, restMin: 15 }),
      )
  const poolIds = matches.map((x) => x.id)
  let prev: string[] = []
  let n = bracket / 2
  let r = 1
  const rounds: number[] = []
  while (n >= 1) {
    const ids: string[] = []
    for (let i = 0; i < n; i++) {
      const id = `r${r}-${i}`
      matches.push(
        m(id, [], { after: r === 1 ? poolIds : [prev[2 * i], prev[2 * i + 1]], final: n === 1 }),
      )
      ids.push(id)
    }
    rounds.push(n)
    prev = ids
    n /= 2
    r++
  }
  return { matches, rounds, poolMinutes: pools * 6 * 45 }
}

for (const [pools, bracket, courts] of [
  [12, 16, 6],
  [12, 16, 4],
  [16, 32, 6],
  [16, 32, 8],
  [24, 32, 8],
  [24, 32, 6],
]) {
  const { matches, rounds, poolMinutes } = tournament(pools, bracket)
  const start = 9 * 60
  const t0 = performance.now()
  const out = schedule({
    days: [{ from: start, to: start + 72 * 60 }],
    courts: Array.from({ length: courts }, (_, i) => ({ id: `P${i + 1}`, central: i === 0 })),
    matches,
  })
  const ms = performance.now() - t0
  // Borne basse : poules à pleine charge (au moins 3 matchs + 2 repos par paire), puis chaque tour du tableau à la suite
  const poolLB = Math.max(Math.ceil(poolMinutes / courts / 45) * 45, 3 * 45 + 2 * 15)
  const bracketLB =
    rounds.reduce((t, n) => t + Math.ceil(n / courts) * 60, 0) + 30 * (rounds.length - 1)
  const lb = poolLB + 15 + bracketLB
  const span = (out.end ?? 0) - start
  // Attente : temps entre deux matchs d'une même paire en poule, au-delà du repos
  const byTeam = new Map<string, number[][]>()
  for (const s of out.slots) {
    const match = matches.find((x) => x.id === s.matchId)
    for (const t of match?.teams ?? []) byTeam.set(t, [...(byTeam.get(t) ?? []), [s.start, s.end]])
  }
  let wait = 0
  let gaps = 0
  for (const list of byTeam.values()) {
    list.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < list.length; i++) {
      wait += list[i][0] - list[i - 1][1] - 15
      gaps++
    }
  }
  console.log(
    `${pools * 4} paires, ${courts} pistes : ${matches.length} matchs, fin ${Math.floor(span / 60)}h${String(span % 60).padStart(2, '0')}, borne ${Math.floor(lb / 60)}h${String(lb % 60).padStart(2, '0')}, écart ${(((span - lb) / lb) * 100).toFixed(1)} %, attente moy. en poule ${Math.round(wait / gaps)} min, ${ms.toFixed(0)} ms, violations ${out.violations.length}`,
  )
}
