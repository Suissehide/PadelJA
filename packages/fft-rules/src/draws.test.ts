import { describe, expect, it } from 'vitest'
import {
  bracketFormatIssues,
  drawSize,
  drawTemplate,
  generateDraw,
  MAX_TEAMS,
  MIN_TEAMS,
  minMatchesPerTeam,
  playDraw,
  validateTemplate,
} from './draws'
import { rng } from './seeding'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

describe('moteur de tableaux', () => {
  it('gabarits valides : aucune place orpheline, aucun renvoi en boucle', () => {
    for (const format of ['TDL', 'TEE', 'TMC'] as const)
      for (const size of [4, 8, 16, 32, 64])
        expect(validateTemplate(drawTemplate(format, size))).toEqual([])
  })

  it('le validateur repère un gabarit cassé', () => {
    const t = drawTemplate('TDL', 4)
    const broken = {
      ...t,
      matches: t.matches.map((m) => (m.id === 'T1.2' ? { ...m, b: { slot: 0 } } : m)),
    }
    const errors = validateTemplate(broken)
    expect(errors).toContain('Place 1 utilisée deux fois')
    expect(errors).toContain('Place 4 non attribuée')
  })

  it('TMC : chaque nombre de paires de 4 à 48, simulé au hasard jusqu’au classement complet 1 à N', () => {
    for (let n = MIN_TEAMS; n <= MAX_TEAMS; n++)
      for (let g = 0; g < 5; g++) {
        const { template, placement } = generateDraw('TMC', ids(n), `tmc-${n}-${g}`)
        const random = rng(`resultats-${n}-${g}`)
        const { places } = playDraw(template, placement, (a, b) => (random() < 0.5 ? a : b))
        expect(places.size).toBe(n)
        expect([...places.values()].sort((x, y) => x - y)).toEqual(
          Array.from({ length: n }, (_, i) => i + 1),
        )
      }
  })

  it('TMC complet (8, 16, 32 paires) : au moins 3 matchs par paire', () => {
    for (const n of [8, 16, 32])
      expect(minMatchesPerTeam(drawTemplate('TMC', n), n)).toBeGreaterThanOrEqual(3)
  })

  it('TDL et TEE : vainqueur et finaliste, perdants classés au rang partagé de leur tour', () => {
    const { template, placement } = generateDraw('TEE', ids(12), 'tee')
    const { places, played } = playDraw(template, placement, (a, b) =>
      Number(a.slice(1)) < Number(b.slice(1)) ? a : b,
    )
    expect(places.get('p1')).toBe(1)
    expect(places.get('p2')).toBe(2)
    expect(places.get('p3')).toBe(3)
    expect(places.size).toBe(12)
    // 12 paires dans 16 places : les 4 meilleures entrent au 2e tour
    for (const top of ['p1', 'p2', 'p3', 'p4'])
      expect(played.find((m) => m.round === 1 && (m.a === top || m.b === top))).toBeUndefined()
    expect(played).toHaveLength(11)
  })

  it('sérialisation : même graine et même gabarit = même tableau ; 48 paires en moins de 200 ms', () => {
    const t0 = performance.now()
    const a = generateDraw('TMC', ids(48), 'graine')
    expect(performance.now() - t0).toBeLessThan(200)
    expect(drawSize(48)).toBe(64)
    expect(generateDraw('TMC', ids(48), a.serialized.seed).serialized).toEqual(a.serialized)
    expect(() => generateDraw('TDL', ids(3), 'x')).toThrow()
  })
})

describe('contrôle du format (PJA-117)', () => {
  it('TDL ne garantit qu’un match, TMC 16 paires en garantit 4 ; 64 paires acceptées', () => {
    expect(bracketFormatIssues('TDL', 16, 3)).toHaveLength(1)
    expect(bracketFormatIssues('TMC', 16, 3)).toEqual([])
    expect(bracketFormatIssues('TMC', 16, 5)[0]).toContain('4 matchs garantis')
    expect(generateDraw('TMC', ids(64), 'g').placement).toHaveLength(64)
  })
})
