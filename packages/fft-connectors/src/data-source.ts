/** Origine d'une donnée importée : toute donnée externe porte `source` et `fetchedAt` (PJA-83). */
export type DataSourceKind = 'moja-file' | 'tenup-public' | 'extension'

export interface DataSource {
  readonly kind: DataSourceKind
  /** Une source désactivée ne doit jamais être appelée. */
  readonly enabled: boolean
}

/** Le connecteur Ten'Up reste désactivé sauf `TENUP_CONNECTOR_ENABLED=true` explicite (PDEC-4). */
export function isTenupConnectorEnabled(env: Record<string, string | undefined>): boolean {
  return env.TENUP_CONNECTOR_ENABLED === 'true'
}
