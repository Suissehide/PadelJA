// Démarrage en production (image Docker) : adresse de la base, migrations, puis l'API.
// L'adresse est construite ici depuis POSTGRES_* : un mot de passe avec / + = (openssl rand -base64)
// doit être encodé dans l'URL, ce que l'interpolation du compose ne fait pas.
import { execSync } from 'node:child_process'

const e = process.env
if (!e.DATABASE_URL) {
  const u = encodeURIComponent
  e.DATABASE_URL = `postgresql://${u(e.POSTGRES_USER)}:${u(e.POSTGRES_PASSWORD)}@${e.POSTGRES_HOST ?? 'postgres'}:${e.POSTGRES_PORT ?? 5432}/${u(e.POSTGRES_DB)}?schema=public`
}
execSync('npx prisma migrate deploy', { stdio: 'inherit' })
await import('../dist/main.js')
