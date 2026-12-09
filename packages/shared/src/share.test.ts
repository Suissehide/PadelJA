import { describe, expect, it } from 'vitest'
import { scoreText, shareText } from './share'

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
})
