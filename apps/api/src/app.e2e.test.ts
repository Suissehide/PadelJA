import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from './test/db'

// Base du seed (pnpm db:seed) ; seuil public bas pour tester le 429.
process.env.DEV_AUTH_HEADER = 'true'
process.env.PUBLIC_RATE_LIMIT = '3'

describe.skipIf(!hasDatabase)(
  'API : permissions, validation, limite de débit (base du seed)',
  () => {
    let app: INestApplication
    let base = ''
    let t = ''

    const call = (path: string, user?: string, init: RequestInit = {}) =>
      fetch(`${base}${path}`, {
        ...init,
        headers: {
          'content-type': 'application/json',
          ...(user && { 'x-dev-user-id': user }),
        },
      })

    beforeAll(async () => {
      const { AppModule } = await import('./app.module.js')
      const { HttpExceptionFilter } = await import('./common/http-exception.filter.js')
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
      app = moduleRef.createNestApplication()
      app.useGlobalFilters(new HttpExceptionFilter())
      await app.listen(0)
      base = await app.getUrl()
      const prisma = testPrisma()
      t = `/tournaments/${(await prisma.tournament.findUniqueOrThrow({ where: { code: 'K7M2QP' } })).id}`
      await prisma.$disconnect()
    })

    afterAll(async () => {
      await app?.close()
    })

    it('route protégée : 401 sans connexion, 200 pour un arbitre, 403 pour un JAP extérieur', async () => {
      expect((await call(t)).status).toBe(401)
      expect((await call(t, 'adjoint-demo')).status).toBe(200)
      const refused = await call(t, 'autre-demo')
      expect(refused.status).toBe(403)
      expect(await refused.json()).toEqual({
        code: 'FORBIDDEN',
        message: 'Réservé aux arbitres du tournoi',
      })
    })

    it('modification réservée au JAP : 403 pour l’adjoint, 200 pour le JAP et l’admin du club', async () => {
      const body = JSON.stringify({ name: 'Open du Lac' })
      expect((await call(t, 'adjoint-demo', { method: 'PATCH', body })).status).toBe(403)
      expect((await call(t, 'jap-demo', { method: 'PATCH', body })).status).toBe(200)
      expect((await call(t, 'admin-demo', { method: 'PATCH', body })).status).toBe(200)
    })

    it('requête invalide : 400 avec le détail Zod, sans rien écrire', async () => {
      const response = await call(t, 'jap-demo', {
        method: 'PATCH',
        body: JSON.stringify({ name: '' }),
      })
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ path: 'name' }],
      })
      const after = (await (await call(t, 'jap-demo')).json()) as { name: string }
      expect(after.name).toBe('Open du Lac')
    })

    it('route publique : 200 puis 429 au-delà du seuil', async () => {
      const statuses: number[] = []
      for (let i = 0; i < 4; i++) statuses.push((await call('/public/tournaments/k7m2qp')).status)
      expect(statuses).toEqual([200, 200, 200, 429])
    })

    it('profil : licence validée, export JSON des données du compte', async () => {
      const bad = await call('/me', 'jap-demo', {
        method: 'PATCH',
        body: JSON.stringify({ licence: '12' }),
      })
      expect(bad.status).toBe(400)
      const ok = await call('/me', 'jap-demo', {
        method: 'PATCH',
        body: JSON.stringify({ licence: '1234567', japLevel: 'JAP2' }),
      })
      expect(await ok.json()).toMatchObject({ licence: '1234567', japLevel: 'JAP2' })
      const started = Date.now()
      const exported = await call('/me/export', 'jap-demo')
      expect(exported.headers.get('content-disposition')).toContain('attachment')
      expect(await exported.json()).toMatchObject({ user: { email: 'jap@padelja.dev' } })
      expect(Date.now() - started).toBeLessThan(60_000)
    })
  },
)
