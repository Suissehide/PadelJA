/** Saisie « 6-4 3-6 7-5 » → sets ; null si illisible. */
export function parseSets(text: string) {
  const sets = text
    .trim()
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((s) => s.split(/[-/:]/).map(Number))
  if (
    !sets.length ||
    sets.length > 3 ||
    sets.some((s) => s.length !== 2 || s.some((n) => !Number.isInteger(n) || n < 0 || n > 7))
  )
    return null
  return sets.map(([a, b]) => ({ a: a as number, b: b as number }))
}

export const formatSets = (sets: { a: number; b: number }[] | null | undefined) =>
  sets?.map((s) => `${s.a}-${s.b}`).join(' ') ?? ''
