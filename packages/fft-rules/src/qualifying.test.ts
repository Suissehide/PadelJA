import { describe, expect, it } from 'vitest'
import { generateQualifying, playQualifying, QE, qualifyingFormats } from './qualifying'
import { rng } from './seeding'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

describe('qualifications + tableau final', () => {
  it('catalogue de 12 à 47 paires : chaque combinaison simulée, toutes les paires classées, 3 matchs minimum', () => {
    let combos = 0
    for (let n = 12; n <= 47; n++) {
      const formats = qualifyingFormats(n)
      // 12, 13 et 15 paires : aucune combinaison ne garantit 3 matchs → poules (PJA-23)
      if (![12, 13, 15].includes(n)) expect(formats.length, `${n} paires`).toBeGreaterThan(0)
      for (const f of formats) {
        combos++
        const random = rng(`q-${n}-${f.finalSize}-${f.qualifiers}`)
        const { places, matches } = playQualifying(f, ids(n), `g${n}`, (a, b) =>
          random() < 0.5 ? a : b,
        )
        expect(places.size).toBe(n)
        expect(
          Math.min(...ids(n).map((t) => matches.get(t) ?? 0)),
          JSON.stringify(f),
        ).toBeGreaterThanOrEqual(3)
      }
    }
    expect(combos).toBeGreaterThan(250)
  })

  it('qe placés hors des places de têtes de série du final, qualif réparties en serpentin', () => {
    const f = { teams: 20, finalSize: 16, qualifiers: 4, sectionSize: 4 }
    const { finalPlacement, sections } = generateQualifying(f, ids(20), 'x')
    expect(finalPlacement[15]).toBe('p1')
    expect(finalPlacement[0]).toBe('p2')
    for (let i = 0; i < 4; i++) expect(finalPlacement).toContain(QE(i))
    expect(sections.map((s) => s.filter(Boolean).length)).toEqual([2, 2, 2, 2])
    expect(sections.flat().filter(Boolean)).toHaveLength(8)
  })

  it('un qualifié favori gagne sa section puis entre dans le final', () => {
    const f = qualifyingFormats(24).find((x) => x.finalSize === 16) ?? qualifyingFormats(24)[0]
    if (!f) throw new Error('aucun format')
    const best = (a: string, b: string) => (Number(a.slice(1)) < Number(b.slice(1)) ? a : b)
    const { places } = playQualifying(f, ids(24), 's', best)
    expect(places.get('p1')).toBe(1)
    // Meilleure paire de qualif : rang ≤ taille du final (elle a joué le final)
    expect(places.get(`p${f.finalSize - f.qualifiers + 1}`)).toBeLessThanOrEqual(f.finalSize)
  })
})
