import { describe, expect, it } from 'vitest'
import { generateTournamentCode, tournamentCodeSchema } from './tournament-code'

describe('code tournoi', () => {
  it('génère un code valide', () => {
    for (let i = 0; i < 50; i++) {
      expect(tournamentCodeSchema.safeParse(generateTournamentCode()).success).toBe(true)
    }
  })

  it('accepte minuscules et espaces, refuse les caractères ambigus', () => {
    expect(tournamentCodeSchema.parse('k7m 2qp')).toBe('K7M2QP')
    expect(tournamentCodeSchema.safeParse('K7M2Q0').success).toBe(false)
    expect(tournamentCodeSchema.safeParse('K7M2Q').success).toBe(false)
  })
})
