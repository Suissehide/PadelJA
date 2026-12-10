import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadEnv } from '../config/env'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-brand-e2e'

/** Marque blanche Club Pro (PJA-99). */
describe.skipIf(!hasDatabase)('Marque blanche (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  const root = new URL(loadEnv().APP_URL).hostname.replace(/^app\./, '')
  const patch = async (body: unknown) => {
    const res = await fetch(`${base}/clubs/${CLUB}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const brand = async (host: string) => {
    const res = await fetch(`${base}/public/clubs/brand?host=${encodeURIComponent(host)}`)
    return { status: res.status, body: (await res.json()) as AnyBody }
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Marque e2e',
        color: '#FFD400',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'ADMIN' } },
      },
    })
  })

  afterAll(async () => {
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('réservée au Club Pro, sous-domaine et domaine résolus, mention masquable', async () => {
    expect((await patch({ subdomain: 'marque-e2e' })).body.code).toBe('CLUB_PRO_REQUIRED')
    await prisma.club.update({ where: { id: CLUB }, data: { pro: true } })
    expect((await patch({ subdomain: 'www' })).status).toBe(400)
    const ok = await patch({ subdomain: 'Marque-E2E', customDomain: 'tournois.marque-e2e.test' })
    expect(ok.body).toMatchObject({
      subdomain: 'marque-e2e',
      customDomain: 'tournois.marque-e2e.test',
    })

    expect((await brand(`marque-e2e.${root}`)).body).toMatchObject({
      clubId: CLUB,
      poweredBy: true,
    })
    expect((await brand('tournois.marque-e2e.test:443')).body.clubId).toBe(CLUB)
    expect((await brand('marque-e2e.ailleurs.test')).status).toBe(404)

    await patch({ hidePoweredBy: true })
    expect((await brand(`marque-e2e.${root}`)).body.poweredBy).toBe(false)
  })
})
