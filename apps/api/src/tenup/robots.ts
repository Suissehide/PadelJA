/**
 * robots.txt (PJA-84) : règles du groupe qui nous vise (« PadelJA-Bot », sinon « * »).
 * La règle la plus longue l'emporte, Allow gagne à égalité ; `*` et `$` comme Google (RFC 9309).
 */
export type Robots = { rules: { allow: boolean; pattern: string }[] }

export const BOT_NAME = 'PadelJA-Bot'

export function parseRobots(text: string, agent = BOT_NAME): Robots {
  const groups: { agents: string[]; rules: Robots['rules'] }[] = []
  let current: (typeof groups)[number] | null = null
  let lastWasAgent = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    const key = (m[1] ?? '').toLowerCase()
    const value = (m[2] ?? '').trim()
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (!current || (key !== 'allow' && key !== 'disallow')) continue
    if (key === 'disallow' && value === '') continue // « Disallow: » vide = tout permis
    current.rules.push({ allow: key === 'allow', pattern: value })
  }
  const mine = groups.filter((g) => g.agents.includes(agent.toLowerCase()))
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'))
  return { rules: chosen.flatMap((g) => g.rules) }
}

const toRegExp = (pattern: string) =>
  new RegExp(
    `^${pattern
      .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\\\$$|\$$/, '$')}`,
  )

/** Chemin (avec la requête) autorisé pour notre robot. */
export function isAllowed(robots: Robots, path: string): boolean {
  let best: { allow: boolean; length: number } | null = null
  for (const r of robots.rules) {
    if (!toRegExp(r.pattern).test(path)) continue
    const length = r.pattern.length
    if (!best || length > best.length || (length === best.length && r.allow))
      best = { allow: r.allow, length }
  }
  return best?.allow ?? true
}
