import { describe, expect, it } from 'vitest'
import { checkTeamChange, manageableRoles } from './club-team'

const base = { self: false, adminCount: 2 } as const

describe('équipe du club', () => {
  it('l’admin gère tous les rôles, le JAP les adjoints, l’adjoint personne', () => {
    expect(manageableRoles(['ADMIN'])).toEqual(['ADMIN', 'JAP', 'ASSISTANT'])
    expect(manageableRoles(['JAP', 'ASSISTANT'])).toEqual(['ASSISTANT'])
    expect(manageableRoles(['ASSISTANT'])).toEqual([])
  })

  it('l’admin nomme un JAP ; le JAP ne peut pas', () => {
    const change = { ...base, before: ['ASSISTANT'], after: ['ASSISTANT', 'JAP'] } as const
    expect(checkTeamChange({ ...change, actorRoles: ['ADMIN'] })).toBeNull()
    expect(checkTeamChange({ ...change, actorRoles: ['JAP'] })?.code).toBe('FORBIDDEN')
  })

  it('le JAP retire un adjoint, pas un JAP ni un admin', () => {
    const actorRoles = ['JAP'] as const
    expect(checkTeamChange({ ...base, actorRoles, before: ['ASSISTANT'], after: [] })).toBeNull()
    expect(checkTeamChange({ ...base, actorRoles, before: ['JAP'], after: [] })?.code).toBe(
      'FORBIDDEN',
    )
    expect(
      checkTeamChange({ ...base, actorRoles, before: ['ADMIN', 'ASSISTANT'], after: ['ADMIN'] }),
    ).toBeNull()
  })

  it('l’adjoint ne retire personne, mais peut quitter le club', () => {
    const actorRoles = ['ASSISTANT'] as const
    expect(checkTeamChange({ ...base, actorRoles, before: ['ASSISTANT'], after: [] })?.code).toBe(
      'FORBIDDEN',
    )
    expect(
      checkTeamChange({ ...base, actorRoles, self: true, before: ['ASSISTANT'], after: [] }),
    ).toBeNull()
  })

  it('personne ne se donne un rôle, même l’admin', () => {
    expect(
      checkTeamChange({
        ...base,
        actorRoles: ['ADMIN'],
        self: true,
        before: ['ADMIN'],
        after: ['ADMIN', 'JAP'],
      })?.code,
    ).toBe('SELF_PROMOTION')
  })

  it('le dernier admin reste admin, même s’il se retire lui-même', () => {
    const last = { actorRoles: ['ADMIN'], adminCount: 1, before: ['ADMIN', 'JAP'] } as const
    expect(checkTeamChange({ ...last, self: true, after: ['JAP'] })?.code).toBe('LAST_ADMIN')
    expect(checkTeamChange({ ...last, self: false, after: [] })?.code).toBe('LAST_ADMIN')
    expect(checkTeamChange({ ...last, adminCount: 2, self: true, after: ['JAP'] })).toBeNull()
  })
})
