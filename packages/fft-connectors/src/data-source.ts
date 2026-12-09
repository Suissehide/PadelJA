import { type MojaImport, type ParseOptions, parseMojaFile } from '@padelja/moja'
import { z } from 'zod'

/** Origine d'une donnée : tout enregistrement importé porte `source` et `fetchedAt` (PJA-83). */
export const dataSourceKindSchema = z.enum(['moja_file', 'tenup_public', 'extension', 'manual'])
export type DataSourceKind = z.infer<typeof dataSourceKindSchema>

/** Valeur de l'enum Prisma `DataSource` correspondant à chaque source. */
export const PRISMA_SOURCE = {
  moja_file: 'MOJA',
  tenup_public: 'TENUP',
  extension: 'EXTENSION',
  manual: 'MANUAL',
} as const satisfies Record<DataSourceKind, string>

const provenance = {
  source: dataSourceKindSchema,
  /** Page d'origine (Ten'Up, fiche MOJA) ; nom du fichier pour un import. */
  sourceUrl: z.string().nullable(),
  fetchedAt: z.string().datetime(),
}

export const tournamentRecordSchema = z.object({
  ...provenance,
  name: z.string().nullable(),
  club: z.string().nullable(),
  /** Identifiant chez la source (n° d'homologation MOJA, id Ten'Up). */
  externalId: z.string().nullable(),
  category: z.string().nullable(),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
})
export const eventRecordSchema = z.object({
  ...provenance,
  category: z.string().nullable(),
  gender: z.enum(['MEN', 'WOMEN', 'MIXED']).nullable(),
})
export const registrationRecordSchema = z.object({
  ...provenance,
  /** Clé stable de la paire (licences triées). */
  key: z.string(),
  status: z.enum(['MAIN', 'QUALIFYING', 'WAITLIST', 'WILDCARD']),
  licences: z.tuple([z.string(), z.string()]),
})
export type TournamentRecord = z.infer<typeof tournamentRecordSchema>
export type EventRecord = z.infer<typeof eventRecordSchema>
export type RegistrationRecord = z.infer<typeof registrationRecordSchema>

/** Interface commune des sources : chaque source n'implémente que ce qu'elle sait lire. */
export interface DataSource {
  readonly kind: DataSourceKind
  listTournaments?(): Promise<TournamentRecord[]>
  getTournament(ref?: string): Promise<TournamentRecord | null>
  getRegistrations?(ref?: string): Promise<RegistrationRecord[]>
}

/** Le connecteur Ten'Up reste désactivé sauf `TENUP_CONNECTOR_ENABLED=true` explicite (PDEC-4). */
export function isTenupConnectorEnabled(env: Record<string, string | undefined>): boolean {
  return env.TENUP_CONNECTOR_ENABLED === 'true'
}

/** Drapeaux par source : Ten'Up désactivé par défaut, les autres actifs. */
export function sourceFlags(
  env: Record<string, string | undefined>,
): Record<DataSourceKind, boolean> {
  return {
    moja_file: true,
    tenup_public: isTenupConnectorEnabled(env),
    extension: true,
    manual: true,
  }
}

export class SourceDisabledError extends Error {
  constructor(readonly kind: DataSourceKind) {
    super(`Source de données désactivée : ${kind}`)
  }
}

/** Registre des sources : une source désactivée n'est jamais appelée, même par erreur. */
export function createRegistry(sources: DataSource[], flags: Record<DataSourceKind, boolean>) {
  const byKind = new Map(sources.map((s) => [s.kind, s]))
  return {
    enabled: () => sources.filter((s) => flags[s.kind]).map((s) => s.kind),
    get(kind: DataSourceKind): DataSource {
      const source = byKind.get(kind)
      if (!flags[kind] || !source) throw new SourceDisabledError(kind)
      return source
    },
  }
}

/**
 * Fichier MOJA déposé par le JAP (PJA-18), première implémentation : lu sur l'appareil, sans réseau.
 * `read()` garde le résultat complet du parseur pour l'écran d'import.
 */
export function mojaFileSource(
  file: { name: string; bytes: Uint8Array },
  options: ParseOptions = {},
) {
  let parsed: MojaImport | null = null
  const fetchedAt = new Date().toISOString()
  const base = { source: 'moja_file' as const, sourceUrl: file.name, fetchedAt }
  const read = () => {
    parsed ??= parseMojaFile(file.bytes, options)
    return parsed
  }
  return {
    kind: 'moja_file' as const,
    read,
    async getTournament(): Promise<TournamentRecord> {
      const m = read().metadata
      return {
        ...base,
        name: m.name,
        club: m.club,
        externalId: m.mojaId,
        category: m.category,
        startsOn: m.startsOn,
        endsOn: m.endsOn,
      }
    },
    async getRegistrations(): Promise<RegistrationRecord[]> {
      return read().pairs.map((p) => ({
        ...base,
        key: p.key,
        status: p.status,
        licences: [p.players[0].licence, p.players[1].licence],
      }))
    },
  } satisfies DataSource & { read: () => MojaImport }
}
