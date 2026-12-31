/** Alphabet GSM 7 bits : un seul autre caractère ramène le SMS de 160 à 70 caractères. */
const GSM =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
/** Caractères GSM de l'extension : ils comptent double. */
const EXTENDED = '^{}\\[~]|€'
const PLAIN: Record<string, string> = { '…': '...', œ: 'oe', Œ: 'OE', '–': '-', '—': '-' }

/** Texte réduit à l'alphabet GSM : « ê » devient « e », « ’ » devient « ' », un emoji disparaît. */
export const gsm = (text: string) =>
  [
    ...text
      .replace(/[‘’]/g, "'")
      .replace(/[«»“”]/g, '"')
      .replace(/\s/g, ' '),
  ]
    .map((c) => {
      if (GSM.includes(c) || EXTENDED.includes(c)) return c
      const plain = PLAIN[c] ?? c.normalize('NFD').replace(/\p{M}/gu, '')
      return [...plain].every((x) => GSM.includes(x)) ? plain : ''
    })
    .join('')

/** Un SMS = 160 caractères = 1 crédit. */
export const SMS_MAX = 160
/** Longueur facturée d'un texte GSM. */
export const smsLength = (text: string) =>
  [...text].reduce((n, c) => n + (EXTENDED.includes(c) ? 2 : 1), 0)
