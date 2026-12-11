import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'
const CLUB = 'club-import-e2e'

/** Import générique (PJA-112) : correspondances mémorisées pour le club et base joueurs limitée au club. */
describe.skipIf(!hasDatabase)('Import générique du club (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as unknown }
  }
  const cleanup = async () => {
    await prisma.player.deleteMany({ where: { clubId: CLUB } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await cleanup()
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Import e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
        players: {
          create: [
            { licence: '7500001', firstName: 'Léa', lastName: 'MARTIN', sex: 'F', birthYear: 1995 },
            // Anonymisé par la purge RGPD : absent du carnet
            { licence: 'anon-x', firstName: 'Joueur', lastName: 'anonymisé', sex: 'M' },
          ],
        },
      },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('mémorise les correspondances et liste les joueurs du club seulement', async () => {
    expect((await call('GET', `/clubs/${CLUB}/import-templates`)).body).toEqual([])
    const template = {
      id: 'perso-1',
      layout: 'pair-per-row',
      columns: { lastName1: ['Joueur'], lastName2: ['Partenaire'] },
      required: ['lastName1', 'lastName2'],
    }
    expect((await call('PUT', `/clubs/${CLUB}/import-templates`, [template])).status).toBe(200)
    expect((await call('GET', `/clubs/${CLUB}/import-templates`)).body).toEqual([template])
    expect((await call('PUT', `/clubs/${CLUB}/import-templates`, [{ id: 'x' }])).status).toBe(400)
    expect((await call('GET', `/clubs/${CLUB}/players`)).body).toEqual([
      {
        licence: '7500001',
        lastName: 'MARTIN',
        firstName: 'Léa',
        sex: 'F',
        birthYear: 1995,
        ranking: null,
        email: null,
        phone: null,
      },
    ])
    expect((await call('GET', '/clubs/club-demo/players')).status).toBe(200) // jap-demo est membre de club-demo
  })
})
