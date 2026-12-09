import { config } from 'dotenv'

// Lit apps/api/.env s'il existe, sinon le .env à la racine du monorepo
config({ path: ['.env', '../../.env'], quiet: true })

import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().default(3000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:8081')
    .transform((value) => value.split(',').map((origin) => origin.trim())),
})

export type Env = z.output<typeof envSchema>

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si l'une est invalide. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  return envSchema.parse(source)
}
