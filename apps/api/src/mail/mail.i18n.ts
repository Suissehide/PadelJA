import { formatDateTime, type Locale, type MessageKey, translate } from '@padelja/shared'

/** Textes et dates d'un e-mail dans la langue du destinataire (PJA-101), à l'heure de Paris. */
export function mailText(locale: Locale) {
  const date = (d: Date | string, opts: Intl.DateTimeFormatOptions) =>
    formatDateTime(locale, d, opts)
  return Object.assign(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars),
    {
      date,
      longDate: (d: Date | string) => date(d, { dateStyle: 'full', timeStyle: 'short' }),
      /** « 18h30 » en français, « 18:30 » ailleurs. */
      hour: (d: Date | string) => {
        const hour = date(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        return locale === 'fr' ? hour.replace(':', 'h') : hour
      },
    },
  )
}
export type MailText = ReturnType<typeof mailText>
