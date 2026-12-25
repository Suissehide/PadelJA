import { describe, expect, it } from 'vitest'
import type { PublicLive } from './schemas/schedule'
import { scoreText, shareLines, shareText } from './share'

describe('partage (PJA-91)', () => {
  it('score vainqueur en premier, texte WhatsApp avec lien', () => {
    expect(
      scoreText(
        [
          { a: 6, b: 2 },
          { a: 3, b: 6 },
          { a: 10, b: 8 },
        ],
        true,
      ),
    ).toBe('6-2 3-6 10-8')
    expect(
      scoreText(
        [
          { a: 2, b: 6 },
          { a: 4, b: 6 },
        ],
        false,
      ),
    ).toBe('6-2 6-4')
    expect(shareText('Open · poules', ['1. A / B'], 'https://x/t/K7')).toBe(
      '*Open · poules*\n\n1. A / B\n\nhttps://x/t/K7',
    )
  })

  it('titre et résultats dans la langue de celui qui partage, français par défaut', () => {
    const live = {
      tournament: { name: 'Open' },
      matches: [],
      events: [
        {
          id: 'e',
          label: 'P100 Messieurs',
          pools: null,
          draw: {
            places: [{ place: 1, team: 'Joueur masqué / LEROY' }],
            matches: [
              {
                id: 'm',
                label: 'Finale',
                teamA: 'Joueur masqué / LEROY',
                teamB: 'DURAND / PETIT',
                teamAId: 'a',
                teamBId: 'b',
                winnerId: 'a',
                walkover: null,
                score: [{ a: 9, b: 3 }],
              },
            ],
          },
        },
      ],
    } as unknown as PublicLive
    expect(shareLines(live, 'match', 'e', 'm')).toEqual({
      title: 'Open · P100 Messieurs · Finale',
      lines: ['Joueur masqué / LEROY bat DURAND / PETIT 9-3'],
    })
    expect(shareLines(live, 'match', 'e', 'm', 'es')).toEqual({
      title: 'Open · P100 Masculino · Final',
      lines: ['Jugador oculto / LEROY gana a DURAND / PETIT 9-3'],
    })
    expect(shareLines(live, 'schedule', undefined, undefined, 'en')).toEqual({
      title: 'Open · order of play',
      lines: ['No upcoming matches'],
    })
  })
})
