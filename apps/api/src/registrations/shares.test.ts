import { describe, expect, it } from 'vitest'
import { autoRate, clubKey, isMember, shareBalances } from './shares'

describe('Tarifs par joueur', () => {
  const club = { name: 'Padel Club des Lucioles' }
  const rates = [
    { id: 'm', kind: 'MEMBER', priceCents: 700 },
    { id: 'y', kind: 'YOUTH', priceCents: 500 },
    { id: 'o', kind: 'OTHER', priceCents: 0 },
  ]

  it('reconnaît le club de la licence malgré la casse, les accents et les mots génériques', () => {
    expect(clubKey('PADEL CLUB DES LUCIOLES')).toBe('lucioles')
    expect(isMember({ clubName: 'PC Lucioles', birthYear: null }, club)).toBe(true)
    expect(isMember({ clubName: 'TC Lyon', birthYear: null }, club)).toBe(false)
    expect(isMember({ clubName: null, birthYear: null }, club)).toBe(false)
  })

  it("applique d'office le tarif le moins cher auquel le joueur a droit, jamais un tarif au choix du JAP", () => {
    expect(autoRate(1000, rates, { clubName: 'Lucioles', birthYear: 1990 }, club, 2027)).toEqual({
      rateId: 'm',
      priceCents: 700,
    })
    expect(autoRate(1000, rates, { clubName: 'Lucioles', birthYear: 2012 }, club, 2027)).toEqual({
      rateId: 'y',
      priceCents: 500,
    })
    expect(autoRate(1000, rates, { clubName: null, birthYear: 1990 }, club, 2027)).toEqual({
      rateId: null,
      priceCents: 1000,
    })
  })
})

describe('Parts de paiement', () => {
  const shares = [
    { id: 'a', priceCents: 1000 },
    { id: 'b', priceCents: 700 },
  ]
  const pay = (shareId: string | null, amountCents: number, method = 'CASH') => ({
    shareId,
    method,
    status: 'SUCCEEDED',
    amountCents,
    refundedCents: 0,
  })

  it('chaque joueur règle sa part', () => {
    expect(shareBalances(shares, [pay('a', 1000)])).toMatchObject([
      { id: 'a', paidCents: 1000, remainingCents: 0 },
      { id: 'b', paidCents: 0, remainingCents: 700 },
    ])
  })

  it('un paiement pour la paire remplit les parts dans l’ordre, frais de service exclus en ligne', () => {
    expect(shareBalances(shares, [pay('a', 300), pay(null, 1600, 'ONLINE')])).toMatchObject([
      { paidCents: 1000, remainingCents: 0 },
      { paidCents: 700, remainingCents: 0 },
    ])
    // En ligne, frais compris : jamais compté au-delà de la part
    expect(shareBalances(shares, [pay('b', 800, 'ONLINE')])[1]).toMatchObject({ paidCents: 700 })
  })
})
