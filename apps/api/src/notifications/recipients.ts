import { type Locale, pickLocale } from '@padelja/shared'

type Reg = {
  contactEmail: string | null
  contactPhone: string | null
  locale: string
  shares: { playerId: string; email: string | null; payToken: string }[]
}
type Member = {
  position: number
  player: {
    id: string
    firstName: string
    lastName: string
    email: string | null
    phone: string | null
  }
}

/** Personne à prévenir pour une paire : un joueur, ou le contact laissé à l'inscription. */
export type Person = {
  /** null : adresse de contact qui n'est celle d'aucun des deux joueurs. */
  name: string | null
  playerId: string | null
  /** En minuscules : c'est elle qui rattache le compte joueur. */
  email: string | null
  phone: string | null
  locale: Locale
  /** A inscrit la paire : lui seul reçoit le lien de gestion. */
  contact: boolean
  /** Lien personnel de sa part de l'inscription. */
  payToken: string | null
}

const clean = (email: string | null | undefined) => email?.trim().toLowerCase() || null

/**
 * Les deux joueurs avec leur adresse la plus sûre : celle donnée à l'inscription (part du joueur), sinon
 * celle de la fiche. Le contact de l'inscription revient au joueur qui a cette adresse, sinon au premier
 * joueur sans adresse, sinon il est prévenu en plus.
 */
export function teamPeople(members: Member[], reg?: Reg | null): Person[] {
  const locale = pickLocale(reg?.locale)
  const people = [...members]
    .sort((a, b) => a.position - b.position)
    .map(({ player: p }): Person => {
      const share = reg?.shares.find((s) => s.playerId === p.id)
      return {
        name: `${p.firstName} ${p.lastName}`,
        playerId: p.id,
        email: clean(share?.email) ?? clean(p.email),
        phone: p.phone,
        locale,
        contact: false,
        payToken: share?.payToken ?? null,
      }
    })
  const email = clean(reg?.contactEmail)
  let captain = email
    ? (people.find((p) => p.email === email) ?? people.find((p) => !p.email))
    : undefined
  if (captain) captain.email = email
  else if (email) {
    captain = {
      name: null,
      playerId: null,
      email,
      phone: null,
      locale,
      contact: true,
      payToken: null,
    }
    people.push(captain)
  }
  if (captain) {
    captain.contact = true
    if (reg?.contactPhone) captain.phone = reg.contactPhone
  }
  return people
}

/** Adresses de la paire, sans doublon (deux joueurs avec la même adresse : un seul e-mail). */
export const emailsOf = (people: Person[]) => [
  ...new Set(people.flatMap((p) => (p.email ? [p.email] : []))),
]
