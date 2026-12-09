import { describe, expect, it } from 'vitest'
import { rankingCsv } from './export'

describe('export du classement', () => {
  it('CSV point-virgule, BOM, CRLF, guillemets si besoin', () => {
    const csv = rankingCsv([
      {
        event: 'P100 Messieurs',
        from: 1,
        to: 1,
        points: 100,
        status: 'MAIN',
        players: [
          { licence: '1234567', lastName: 'DURAND', firstName: 'Paul' },
          { licence: '7654321', lastName: "D'ARC; JEANNE", firstName: 'Léa' },
        ],
      },
    ])
    expect(csv.startsWith('﻿Epreuve;Rang;')).toBe(true)
    expect(csv).toContain(
      '\r\nP100 Messieurs;1;1;1234567;DURAND;Paul;7654321;"D\'ARC; JEANNE";Léa;100;MAIN\r\n',
    )
  })
})
