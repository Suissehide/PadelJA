import { describe, expect, it, vi } from 'vitest'
import {
  createRegistry,
  type DataSource,
  isTenupConnectorEnabled,
  mojaFileSource,
  registrationRecordSchema,
  SourceDisabledError,
  sourceFlags,
  tournamentRecordSchema,
} from './data-source'

describe("connecteur Ten'Up", () => {
  it('désactivé par défaut', () => {
    expect(isTenupConnectorEnabled({})).toBe(false)
    expect(isTenupConnectorEnabled({ TENUP_CONNECTOR_ENABLED: '1' })).toBe(false)
    expect(isTenupConnectorEnabled({ TENUP_CONNECTOR_ENABLED: 'true' })).toBe(true)
  })
})

describe('registre des sources', () => {
  it('une source désactivée n’est jamais appelée', async () => {
    const getTournament = vi.fn(async () => null)
    const tenup: DataSource = { kind: 'tenup_public', getTournament }
    const registry = createRegistry([tenup], sourceFlags({}))
    expect(registry.enabled()).toEqual([])
    expect(() => registry.get('tenup_public')).toThrow(SourceDisabledError)
    expect(getTournament).not.toHaveBeenCalled()
    const on = createRegistry([tenup], sourceFlags({ TENUP_CONNECTOR_ENABLED: 'true' }))
    await on.get('tenup_public').getTournament('x')
    expect(getTournament).toHaveBeenCalledOnce()
  })
})

describe('source fichier MOJA', () => {
  const csv = [
    'Nom J1;Prénom J1;Licence J1;Classement J1;Nom J2;Prénom J2;Licence J2;Classement J2',
    'MARTIN;Léa;1234567;120;DURAND;Max;7654321;300',
    'PETIT;Jo;2345678;;ROUX;Al;8765432;50',
  ].join('\n')
  const source = mojaFileSource({ name: 'export.csv', bytes: new TextEncoder().encode(csv) })

  it('chaque enregistrement porte source, sourceUrl et fetchedAt', async () => {
    const regs = await source.getRegistrations()
    expect(regs).toHaveLength(2)
    for (const r of regs) {
      expect(registrationRecordSchema.parse(r)).toMatchObject({
        source: 'moja_file',
        sourceUrl: 'export.csv',
      })
      expect(Number.isNaN(Date.parse(r.fetchedAt))).toBe(false)
    }
    expect(tournamentRecordSchema.parse(await source.getTournament()).source).toBe('moja_file')
  })

  it('même résultat que le parseur seul (aucune régression)', async () => {
    expect(source.read().pairs.map((p) => p.key)).toEqual(
      (await source.getRegistrations()).map((r) => r.key),
    )
    expect(source.read().pairs[0].players[0].lastName).toBe('MARTIN')
  })
})
