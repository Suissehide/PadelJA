import { describe, expect, it } from 'vitest'
import { gsm, smsLength } from '../sms'
import {
  messageFitsSms,
  messageScope,
  messageSms,
  messageText,
  sendMessageSchema,
} from './messages'

const base = { minutes: null, place: null, text: '' }

describe('message du JA (PJA-124)', () => {
  it('traduit les modèles, garde la précision telle quelle', () => {
    const m = { ...base, kind: 'DELAY' as const, minutes: 30, text: 'Buvette ouverte.' }
    expect(messageText(m, 'en')).toBe(
      '30 min delay: matches are starting later than planned. Buvette ouverte.',
    )
    expect(messageText({ ...base, kind: 'FREE', text: ' À 14 h ' }, 'es')).toBe('À 14 h')
    const slot = { audience: 'SLOT', eventLabel: null, slotAt: '2027-02-06T13:00:00.000Z' }
    expect(messageScope(slot, 'fr')).toContain('14:00')
    expect(messageScope({ ...slot, audience: 'EVENT', eventLabel: 'P100 Dames' }, 'en')).toBe(
      'P100 Women',
    )
  })
  it('tient dans un SMS de 160 caractères GSM, dans chaque langue', () => {
    for (const kind of ['DELAY', 'RAIN'] as const)
      expect(
        messageFitsSms('Open de Noël du Tennis Club de Brest', { ...base, kind, minutes: 120 }),
      ).toBe(true)
    expect(messageFitsSms('Open', { ...base, kind: 'FREE', text: 'a'.repeat(160) })).toBe(false)
    expect(
      messageSms('Open', { ...base, kind: 'FREE', text: 'Fenêtre d’été, ça va 🎾 10 €' }),
    ).toBe("Open : Fenetre d'été, ca va  10 €")
    expect(gsm('ligue\u00a0à la télé')).toBe('ligue à la télé')
    expect(smsLength('10 €')).toBe(5)
  })
  it('refuse un message ou une cible incomplets', () => {
    const ok = { kind: 'RAIN', audience: 'ALL', channels: ['EMAIL'], clientRef: 'ref-12345' }
    const valid = (x: object) => sendMessageSchema.safeParse({ ...ok, ...x }).success
    expect(valid({})).toBe(true)
    expect(valid({ kind: 'DELAY' })).toBe(false)
    expect(valid({ kind: 'FREE', text: '  ' })).toBe(false)
    expect(valid({ audience: 'EVENT' })).toBe(false)
    expect(valid({ audience: 'SLOT' })).toBe(false)
    expect(valid({ channels: [] })).toBe(false)
  })
})
