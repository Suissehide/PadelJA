import { type Locale, pickLocale } from '@padelja/shared'
import { toMsisdn } from '../sms/sms.service'

type Entry = {
  teamId: string
  locale: string
  contactEmail: string | null
  contactPhone: string | null
  shares: { email: string | null }[]
  team: { members: { player: { email: string | null; phone: string | null } }[] }
}
export type Recipient = { teamId: string; locale: Locale; emails: string[]; phone: string | null }

/**
 * Contacts de chaque paire : e-mail aux deux joueurs, SMS à un mobile par paire (1 crédit). Un joueur
 * inscrit dans deux épreuves ne reçoit le message qu'une fois : son adresse reste à la première paire.
 */
export function recipientsOf(entries: Entry[]): Recipient[] {
  const seen = new Set<string>()
  const fresh = (x: string) => !seen.has(x) && !!seen.add(x)
  const teams = new Map<string, Entry[]>()
  for (const e of entries) teams.set(e.teamId, [...(teams.get(e.teamId) ?? []), e])
  return [...teams]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([teamId, regs]) => {
      const players = regs[0]?.team.members.map((m) => m.player) ?? []
      const emails = [
        ...players.map((p) => p.email),
        ...regs.flatMap((r) => [r.contactEmail, ...r.shares.map((s) => s.email)]),
      ].flatMap((x) => (x?.trim() ? [x.trim().toLowerCase()] : []))
      const phones = [...players.map((p) => p.phone), ...regs.map((r) => r.contactPhone)].flatMap(
        (x) => toMsisdn(x) ?? [],
      )
      return {
        teamId,
        locale: pickLocale(regs[0]?.locale),
        emails: emails.filter(fresh),
        phone: phones.find(fresh) ?? null,
      }
    })
}
