import type { ClubRole } from './schemas/enums'

/**
 * Qui gère l'équipe du club (PJA, « Équipe et rôles »). Règles communes à l'API, qui les applique,
 * et à l'app, qui n'affiche que les gestes permis :
 * - l'admin donne et retire tous les rôles ;
 * - le JAP ne gère que les adjoints ;
 * - l'adjoint ne gère personne ;
 * - personne ne s'ajoute de rôle à soi-même ; chacun peut en revanche lâcher un de ses rôles ou quitter le club ;
 * - le club garde toujours au moins un administrateur.
 */
export const CLUB_ROLE_ORDER: readonly ClubRole[] = ['ADMIN', 'JAP', 'ASSISTANT']

/** Rôles qu'un membre peut donner ou retirer aux autres. */
export function manageableRoles(actor: readonly ClubRole[]): ClubRole[] {
  if (actor.includes('ADMIN')) return [...CLUB_ROLE_ORDER]
  if (actor.includes('JAP')) return ['ASSISTANT']
  return []
}

export type TeamChange = {
  /** Rôles de celui qui agit dans ce club (hérités de l'organisation compris). */
  actorRoles: readonly ClubRole[]
  /** Celui qui agit est-il le membre visé ? */
  self: boolean
  /** Rôles actuels du membre visé dans ce club. */
  before: readonly ClubRole[]
  /** Rôles voulus ; vide = le membre quitte le club. */
  after: readonly ClubRole[]
  /** Nombre d'administrateurs du club, avant le changement. */
  adminCount: number
}

export type TeamRefusal = { code: 'FORBIDDEN' | 'SELF_PROMOTION' | 'LAST_ADMIN'; message: string }

/** null si le changement est permis, sinon la raison du refus. */
export function checkTeamChange(c: TeamChange): TeamRefusal | null {
  const added = c.after.filter((r) => !c.before.includes(r))
  const removed = c.before.filter((r) => !c.after.includes(r))
  if (c.self && added.length)
    return {
      code: 'SELF_PROMOTION',
      message: 'Vous ne pouvez pas vous donner un rôle : demandez-le à un administrateur',
    }
  const allowed = manageableRoles(c.actorRoles)
  const outOfReach = [...added, ...(c.self ? [] : removed)].filter((r) => !allowed.includes(r))
  if (outOfReach.length)
    return {
      code: 'FORBIDDEN',
      message: c.actorRoles.includes('JAP')
        ? 'Un JAP ne gère que les adjoints ; les autres rôles sont réservés à l’administrateur'
        : 'Seul l’administrateur du club gère l’équipe',
    }
  if (removed.includes('ADMIN') && c.adminCount <= 1)
    return {
      code: 'LAST_ADMIN',
      message: 'Le club doit garder au moins un administrateur : nommez-en un autre d’abord',
    }
  return null
}

/** Ce que l'utilisateur peut faire dans « Équipe et rôles », en une phrase. */
export function teamPowers(actor: readonly ClubRole[]): string {
  if (actor.includes('ADMIN'))
    return 'Administrateur : vous invitez, changez les rôles et retirez tous les membres.'
  if (actor.includes('JAP'))
    return 'JAP : vous invitez et retirez les adjoints. Les autres rôles sont gérés par l’administrateur.'
  return 'Adjoint : vous consultez l’équipe. L’administrateur gère les rôles.'
}
