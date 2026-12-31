import { describe, expect, it } from 'vitest'
import {
  drawHtml,
  jaExpensesHtml,
  jaReportHtml,
  printName,
  registrationsHtml,
  teamLabels,
} from './print'
import type { DrawView, JaReport } from './schemas/draws'

const p = (lastName: string, birthYear: number | null, ranking: number | null = null) => ({
  firstName: 'Léa',
  lastName,
  birthYear,
  ranking,
})
const all = { rankings: true, scores: true, blank: false }

describe('impression', () => {
  it('masque le nom des moins de 15 ans', () => {
    expect(printName(p('DURAND', 2015), true, 2027)).toBe('Léa D.')
    expect(printName(p('DURAND', 2010), true, 2027)).toBe('DURAND')
    expect(printName(p('DURAND', null), true, 2027)).toBe('DURAND')
  })

  it('joueur opposé à l’affichage : « Joueur masqué » en public, nom pour le JAP', () => {
    const hidden = { ...p('DURAND', 1990), hideName: true }
    expect(printName(hidden, true, 2027)).toBe('Joueur masqué')
    expect(printName(hidden, false, 2027)).toBe('DURAND')
    expect(printName(p('DURAND', 2015), false, 2027)).toBe('DURAND')
  })

  it('liste des inscrits : WC numérotée, classements en option, HTML échappé', () => {
    const regs = [
      {
        teamId: 't1',
        players: [p('A<B', null, 120), p('C', null)],
        status: 'WILDCARD' as const,
        seed: null,
        wildcardNumber: 2,
        waitlistRank: null,
      },
    ]
    const html = registrationsHtml('Open', regs, all)
    expect(html).toContain('A&lt;B (120) / C')
    expect(html).toContain('WC2')
    expect(teamLabels(regs, { ...all, rankings: false }).get('t1')).toBe('A<B / C')
  })

  it('rapport et note de frais : français par défaut, traduits sauf ce que le JA a écrit', () => {
    const report: JaReport = {
      tournament: 'Open',
      club: 'Club',
      dates: '06/03/2027 au 07/03/2027',
      homologation: '42',
      referee: 'Léa',
      incidents: [
        {
          id: 'i',
          kind: 'DISPUTE',
          text: 'Balle litigieuse',
          at: '2027-03-06T10:00:00Z',
          context: 'P100 Messieurs · Finale · A / B',
        },
      ],
      forfeits: [],
      expenses: {
        lines: [
          { label: 'Repas', quantity: 2, unitCents: 1550 },
          { label: 'Péage', quantity: 1, unitCents: 420 },
        ],
      },
      balls: { estimate: 6, opened: 4, costCents: null },
    }
    const fr = jaReportHtml(report)
    expect(fr).toContain('Rapport du JA · Open')
    expect(fr).toContain('06/03/2027 au 07/03/2027 · homologation 42 · JA Léa')
    expect(fr).toContain('Aucun forfait.')
    const en = jaReportHtml(report, 'en')
    expect(en).toContain('P100 Men · Final · A / B')
    expect(en).toContain('Balle litigieuse')
    expect(en).not.toMatch(/Aucun|Litige|FORFAITS|BALLES| au /)
    const es = jaExpensesHtml(report, 'es')
    expect(es).toContain('Comidas')
    expect(es).toContain('Péage')
    expect(jaExpensesHtml(report)).toContain('35,20')
  })

  it('tableau vierge : ni noms ni scores', () => {
    const draw = {
      stageId: 's',
      format: 'TMC',
      size: 4,
      seed: 'x',
      places: [],
      matches: [
        {
          id: 'm',
          round: 1,
          order: 0,
          section: '1-4',
          label: 'Demi-finales',
          teamAId: 't1',
          teamBId: 't2',
          teamA: 'X',
          teamB: 'Y',
          status: 'FINISHED' as const,
          score: [{ a: 9, b: 3 }],
          winnerId: 't1',
          walkover: null,
          version: 1,
        },
      ],
    }
    const labels = new Map([['t1', 'DURAND / LEROY']])
    expect(drawHtml('Open', draw, labels, all)).toContain('9-3')
    expect(drawHtml('Open', draw, labels, all)).toContain('DURAND / LEROY')
    const blank = drawHtml('Open', draw, labels, { ...all, blank: true })
    expect(blank).not.toContain('DURAND')
    expect(blank).not.toContain('9-3')
  })
  it('tableau : chaque match relié à ceux qui l’alimentent', () => {
    const m = (id: string, round: number, order: number, section: string) =>
      ({ id, round, order, section, label: section }) as DrawView['matches'][number]
    const draw = {
      format: 'TMC',
      size: 4,
      matches: [m('a', 1, 0, '1-4'), m('b', 1, 1, '1-4'), m('c', 2, 0, '1-2'), m('d', 2, 1, '3-4')],
    } as DrawView
    const html = drawHtml('Open', draw, new Map(), all)
    expect(html.match(/class="f"/g)).toHaveLength(2)
    expect(html.match(/class="c out"/g)).toHaveLength(2)
    expect(html.match(/class="c in"/g)).toHaveLength(1)
    // Le match pour la 3e place forme son propre arbre, sans trait
    expect(html.match(/class="c"/g)).toHaveLength(1)
  })
})
