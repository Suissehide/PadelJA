import { config } from 'dotenv'

config({ path: ['.env', '../../.env'], quiet: true })

import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

/** Base des tests d'intégration : celle de DATABASE_URL (Postgres local ou service CI). */
export const hasDatabase = Boolean(process.env.DATABASE_URL)

export function testPrisma() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 2 }),
  })
}
