import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { TenupService } from './tenup.service'

const ADMIN = 'tenup-admin-e2e'

/** Supervision du connecteur au back-office plateforme (PJA-86) : réservé à l'équipe, journalisé. */
describe.skipIf(!hasDatabase)('Connecteur Ten’Up au back-office', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const call = async (user: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    // biome-ignore lint/suspicious/noExplicitAny: réponse JSON lue champ par champ
    return { status: res.status, body: (await res.json().catch(() => null)) as any }
  }
  const cleanup = async () => {
    await prisma.connectorState.deleteMany({ where: { source: 'TENUP' } })
    await prisma.auditLog.deleteMany({ where: { actorId: ADMIN } })
    await prisma.user.deleteMany({ where: { id: ADMIN } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    // Connecteur configuré pour ce test (TENUP_CONNECTOR_ENABLED=true)
    app.get(TenupService).enabled = true
    await cleanup()
    await prisma.user.create({
      data: { id: ADMIN, email: `${ADMIN}@example.test`, platformAdmin: true },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app.close()
  })

  it('coupure manuelle : l’app ne propose plus Ten’Up, remise en marche journalisée', async () => {
    expect((await call('jap-demo', 'GET', '/platform/tenup')).status).toBe(403)
    expect((await call('jap-demo', 'PUT', '/platform/tenup', { active: false })).status).toBe(403)

    expect((await call(ADMIN, 'GET', '/platform/tenup')).body).toMatchObject({
      configured: true,
      active: true,
      cut: null,
      lastRun: null,
      threshold: 0.2,
    })
    expect((await call('jap-demo', 'GET', '/tenup/status')).body).toEqual({ enabled: true })

    const cut = await call(ADMIN, 'PUT', '/platform/tenup', { active: false })
    expect(cut.body).toMatchObject({ active: false, cut: { reason: 'MANUAL', by: ADMIN } })
    expect((await call('jap-demo', 'GET', '/tenup/status')).body).toEqual({ enabled: false })
    const lookup = await call('jap-demo', 'GET', '/tenup/tournament?url=tenup.fft.fr/tournoi/1')
    expect(lookup.status).toBe(404)

    expect((await call(ADMIN, 'PUT', '/platform/tenup', { active: true })).body.active).toBe(true)
    expect((await call('jap-demo', 'GET', '/tenup/status')).body).toEqual({ enabled: true })
    const audit = await prisma.auditLog.findMany({
      where: { actorId: ADMIN },
      orderBy: { createdAt: 'asc' },
    })
    expect(audit.map((a) => a.action)).toEqual(['tenup.cut', 'tenup.resume'])
  })
})
