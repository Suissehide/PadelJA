import { convocationSms, convocationText, LOCALES, matchCallSms } from '@padelja/shared'
import { describe, expect, it } from 'vitest'
import { magicLinkMail, signInCodeMail } from '../auth/auth.mails'
import { convocationMail } from '../draws/convocations.mails'
import { REFUND_REASONS, receiptMail, refundMail } from '../payments/payments.mails'
import {
  decisionMail,
  registrationMail,
  shareMail,
  waitlistMail,
} from '../public/registration.mails'

const to = 'joueur@example.test'
const at = new Date('2027-03-06T17:30:00Z')
const url = 'https://app.example.test/c/abcdefghijklmnopqrstuvwxy'
const reg = {
  tournament: 'Open d’hiver',
  event: 'P100 Messieurs',
  players: ['Ana Lo', 'Bo Li'],
}
const match = {
  tournament: 'Open d’hiver du Padel Club',
  eventLabel: 'P100 Messieurs',
  label: 'Demi-finales',
  scheduledAt: at.toISOString(),
  court: 'Piste 3',
  opponent: 'LO / LI',
  url,
}

/** Tous les e-mails qu'un joueur peut recevoir, dans une langue. */
const all = (l: (typeof LOCALES)[number]) => [
  ...(['SOLO', 'WAITLIST', 'PENDING_VALIDATION', 'WITHDRAWN', 'CONFIRMED'] as const).flatMap(
    (status) => [
      registrationMail(to, { ...reg, status, waitlistRank: 2, url }, l),
      decisionMail(to, { ...reg, status, waitlistRank: 2, message: 'OK' }, l),
    ],
  ),
  registrationMail(to, { ...reg, status: 'CONFIRMED', waitlistRank: null, url, payBefore: at }, l),
  ...(['OFFER', 'PROMOTED', 'PAY', 'EXPIRED', 'CUT_IN', 'CUT_OUT'] as const).map((kind) =>
    waitlistMail(to, { ...reg, kind, expiresAt: at, url }, l),
  ),
  ...(['PAY', 'PAIRED', 'PARTNER_PAID', 'REMINDER'] as const).map((kind) =>
    shareMail(to, { ...reg, kind, amountCents: 1250, payBefore: at, status: 'CONFIRMED', url }, l),
  ),
  receiptMail(
    to,
    {
      ...reg,
      club: { name: 'Club', address: null, city: 'Nantes', fftNumber: '123' },
      amountCents: 2600,
      feeCents: 100,
      paidAt: at,
    },
    l,
  ),
  ...Object.values(REFUND_REASONS).map((reason) =>
    refundMail(to, { ...reg, club: 'Club', amountCents: 2500, reason }, l),
  ),
  convocationMail(to, { ...match, text: convocationText(match, l) }, l),
  magicLinkMail(to, url, '482913', l),
  signInCodeMail(to, '482913', l),
]

describe('E-mails et SMS du joueur dans sa langue (PJA-101)', () => {
  it.each(LOCALES)('%s : aucune variable oubliée, langue annoncée', (l) => {
    for (const m of all(l)) {
      expect(`${m.subject}\n${m.text}`).not.toMatch(/\{\w+\}|undefined/)
      expect(m.html).toContain(`<html lang="${l}">`)
      expect(m.html).not.toMatch(/>[^<]*\{\w+\}[^<]*</)
    }
  })

  it('aucun mot français dans les versions anglaise et espagnole', () => {
    for (const l of ['en', 'es'] as const)
      for (const m of all(l))
        expect(`${m.subject}\n${m.text}`).not.toMatch(
          /\b(ton|ta|tu es|votre|paire|avant le|Messieurs|Piste|inscription|juge|Demi)\b/,
        )
  })

  it('traduit les libellés calculés, garde le format français de l’heure', () => {
    expect(convocationText(match, 'es')).toContain('P100 Masculino · Semifinales')
    const html = (l: 'fr' | 'en') => convocationMail(to, { ...match, text: '' }, l).html
    expect(html('fr')).toContain('18h30')
    expect(html('en')).toContain('18:30')
  })

  it.each(LOCALES)('%s : les SMS tiennent en un envoi (alphabet GSM, 160 caractères)', (l) => {
    for (const sms of [convocationSms(match, l), matchCallSms({ ...match, court: 'Piste 3' }, l)]) {
      expect(sms.replace(/’/g, "'").length).toBeLessThanOrEqual(160)
      if (l === 'es') expect(sms).not.toMatch(/[áíóú]/)
    }
  })
})
