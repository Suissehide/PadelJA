import { describe, expect, it } from 'vitest'
import { canActOnTournament } from './permissions'

describe('canActOnTournament', () => {
  it('route JAP : refuse l’adjoint, accepte le JAP et l’admin du club', () => {
    expect(canActOnTournament(['JAP'], 'ASSISTANT', [])).toBe(false)
    expect(canActOnTournament(['JAP'], 'JAP', [])).toBe(true)
    expect(canActOnTournament(['JAP'], null, ['ADMIN'])).toBe(true)
  })
  it('route adjoint : accepte l’adjoint et le JAP, refuse un JAP du club non arbitre du tournoi', () => {
    expect(canActOnTournament(['ASSISTANT'], 'ASSISTANT', [])).toBe(true)
    expect(canActOnTournament(['ASSISTANT'], 'JAP', [])).toBe(true)
    expect(canActOnTournament(['ASSISTANT'], null, ['JAP'])).toBe(false)
  })
})
