import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRules, RULES_2026_2027, RULES_VERSIONS } from '@padelja/fft-rules'
import { parseRows, type Template, UnknownTemplateError } from '@padelja/moja'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { PlatformService } from './platform.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

const ADMIN = 'platform-admin-e2e'
const TEMPLATE = 'e2e-gabarit-v2'
const CLUB = 'club-rules-e2e'

/** Back-office plateforme (PJA-78) : accès, recherche, Club Pro journalisé, « en tant que », gabarit MOJA, saison FFT. */
describe.skipIf(!hasDatabase)('Back-office plateforme (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  const call = async (
    user: string,
    method: string,
    path: string,
    body?: unknown,
    extra: Record<string, string> = {},
  ) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as AnyBody }
  }
  const cleanup = async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: ADMIN } })
    await prisma.mojaTemplate.deleteMany({ where: { id: TEMPLATE } })
    await prisma.rulesVersion.deleteMany({ where: { version: '2027-2028' } })
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
    await prisma.user.deleteMany({ where: { id: ADMIN } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await cleanup()
    await prisma.user.create({
      data: { id: ADMIN, email: `${ADMIN}@example.test`, platformAdmin: true },
    })
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Bascule e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.club.update({ where: { id: 'club-demo' }, data: { pro: false, proManual: false } })
    delete RULES_VERSIONS['2027-2028']
    await prisma.$disconnect()
    await app.close()
  })

  it('réservé à l’équipe, recherche, Club Pro journalisé avant / après', async () => {
    expect((await call('jap-demo', 'GET', '/platform/search?q=bordeaux')).status).toBe(403)
    const t = performance.now()
    const found = (await call(ADMIN, 'GET', '/platform/search?q=bordeaux')).body
    expect(performance.now() - t).toBeLessThan(2000)
    expect(found.clubs.map((c: AnyBody) => c.id)).toContain('club-demo')
    expect((await call(ADMIN, 'GET', '/platform/search?q=jap@padelja')).body.users[0].id).toBe(
      'jap-demo',
    )
    const club = (await call(ADMIN, 'PATCH', '/platform/clubs/club-demo', { pro: true })).body
    expect(club).toMatchObject({ pro: true, id: 'club-demo' })
    expect(club.members.some((m: AnyBody) => m.userId === 'jap-demo')).toBe(true)
    const log = (await call(ADMIN, 'GET', '/platform/audit')).body
    expect(log[0]).toMatchObject({
      action: 'club.pro',
      target: 'club-demo',
      before: { pro: false },
      after: { pro: true },
    })
  })

  it('« en tant que » : refusé sans ouverture journalisée, puis vu comme le compte ciblé, jamais vers la plateforme', async () => {
    const as = { 'x-impersonate': 'jap-demo' }
    expect((await call(ADMIN, 'GET', '/clubs', undefined, as)).status).toBe(403)
    expect((await call('jap-demo', 'POST', '/platform/impersonate/jap-demo')).status).toBe(403)
    expect((await call(ADMIN, 'POST', '/platform/impersonate/jap-demo')).status).toBe(201)
    const clubs = (await call(ADMIN, 'GET', '/clubs', undefined, as)).body
    expect(clubs.map((c: AnyBody) => c.id)).toContain('club-demo')
    expect((await call(ADMIN, 'GET', '/platform/audit', undefined, as)).status).toBe(403)
    // Un non-admin ne peut pas se faire passer pour un autre, même avec l'en-tête
    expect(
      (await call('jap-demo', 'GET', '/clubs', undefined, { 'x-impersonate': ADMIN })).status,
    ).toBe(403)
    const starts = await prisma.auditLog.count({
      where: { actorId: ADMIN, action: 'impersonate.start' },
    })
    expect(starts).toBe(1)
  })

  it('nouveau gabarit MOJA sans mise en production, et nouvelle saison FFT', async () => {
    const template: Template = {
      id: TEMPLATE,
      layout: 'pair-per-row',
      columns: {
        lastName1: ['patronyme a'],
        firstName1: ['prenom a'],
        licence1: ['lic a'],
        lastName2: ['patronyme b'],
        firstName2: ['prenom b'],
        licence2: ['lic b'],
      },
    }
    const rows = [
      ['Patronyme A', 'Prénom A', 'Lic A', 'Patronyme B', 'Prénom B', 'Lic B'],
      ['Martin', 'Léa', '1234567', 'Durand', 'Max', '7654321'],
    ]
    expect(() => parseRows(rows)).toThrow(UnknownTemplateError)
    expect(
      (await call(ADMIN, 'PUT', '/platform/moja-templates', { ...template, active: true })).status,
    ).toBe(200)
    const served = (await call('jap-demo', 'GET', '/referential/moja-templates')).body
    const parsed = parseRows(rows, { templates: served })
    expect(parsed.template).toBe(TEMPLATE)
    expect(parsed.pairs).toHaveLength(1)

    const next = { ...RULES_2026_2027, sportingYear: 2028 }
    expect(
      (await call(ADMIN, 'PUT', '/platform/rules', { version: '2027-2028', rules: next })).status,
    ).toBe(200)
    expect(getRules('2027-2028').sportingYear).toBe(2028)
    const pub = await fetch(`${base}/referential/rules`)
    const status = (await pub.json()) as AnyBody
    expect(status.versions.map((r: AnyBody) => r.version)).toContain('2027-2028')
    expect(status.active).toBe('2026-2027')
    expect(
      (await call(ADMIN, 'PUT', '/platform/rules', { version: '2027', rules: next })).status,
    ).toBe(400)
  })

  it('bascule de saison à 00:00 heure de Paris, les tournois existants gardent leurs règles', async () => {
    const platform = app.get(PlatformService)
    const tournament = (startsOn: string) =>
      call('jap-demo', 'POST', `/clubs/${CLUB}/tournaments`, {
        name: `Tournoi ${startsOn}`,
        startsOn,
        endsOn: startsOn,
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 8 }],
      })
    const created = await tournament('2027-06-05')
    const before = created.body
    expect(before.rulesVersion).toBe('2026-2027')
    // Saison préparée en amont (2027-2028 enregistrée par le test précédent), programmée au 1er janvier 2030
    const next = { ...RULES_2026_2027, sportingYear: 2028 }
    const saved = await call(ADMIN, 'PUT', '/platform/rules', {
      version: '2027-2028',
      rules: next,
      activatesOn: '2030-01-01',
    })
    expect(saved.body.active).toBe('2026-2027')
    expect(await platform.activateDue(new Date('2029-12-31T22:59:59Z'))).toBe('2026-2027')
    expect(await platform.activateDue(new Date('2029-12-31T23:00:00Z'))).toBe('2027-2028')
    const after = (await tournament('2030-03-02')).body
    expect(after.rulesVersion).toBe('2027-2028')
    const kept = await prisma.tournament.findUniqueOrThrow({ where: { id: before.id } })
    expect(kept.rulesVersion).toBe('2026-2027')
    expect(
      (
        await call('jap-demo', 'POST', `/tournaments/${before.id}/events`, {
          category: 'P250',
          gender: 'WOMEN',
          matchFormat: 'D2',
          maxTeams: 8,
        })
      ).status,
    ).toBe(201)
    expect(
      await prisma.auditLog.count({
        where: { actorId: 'system', action: 'fft.activate', target: '2027-2028' },
      }),
    ).toBeGreaterThan(0)
    // Retour à la saison du code tant que rien n'est échu
    expect(await platform.activateDue()).toBe('2026-2027')
    await prisma.auditLog.deleteMany({ where: { actorId: 'system', action: 'fft.activate' } })
  })
})
