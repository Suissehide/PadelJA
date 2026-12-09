import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { MailContent } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Plusieurs arbitres (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()
  const sent: MailContent[] = []
  const req = async (
    path: string,
    method = 'GET',
    body?: unknown,
    user = 'jap-demo',
  ): Promise<{ status: number; body: AnyBody }> => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
    return { status: res.status, body: await res.json() }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const { MailService } = await import('../mail/mail.service.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    vi.spyOn(moduleRef.get(MailService), 'send').mockImplementation(async (m) => {
      sent.push(m)
    })
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    const res = await fetch(`${base}/clubs/club-demo/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test arbitres',
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 4; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(8_900_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Cl${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '89' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '89' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it("invitation d'un adjoint, droits limités, journal, retrait immédiat", async () => {
    const asAdjoint = (path: string, method = 'GET', body?: unknown) =>
      req(path, method, body, 'adjoint-demo')
    expect((await asAdjoint('/referees')).status).toBe(403)

    // Seul le JAP principal invite
    const inv = await req('/referees', 'POST', { email: 'Adjoint@padelja.dev' })
    expect(inv.status).toBe(201)
    expect(inv.body.invitations).toHaveLength(1)
    const token = /token=([\w-]+)/.exec(sent.at(-1)?.text ?? '')?.[1]
    const accept = await fetch(`${base}/invitations/accept`, {
      method: 'POST',
      body: JSON.stringify({ token }),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'adjoint-demo' },
    })
    expect(accept.status).toBe(201)
    const view = (await asAdjoint('/referees')).body
    expect(view.referees.map((r: { role: string }) => r.role)).toEqual(['JAP', 'ASSISTANT'])
    expect(view.invitations).toHaveLength(0)
    expect((await asAdjoint('/referees', 'POST', { email: 'x@padelja.dev' })).status).toBe(403)

    // L'adjoint saisit les scores, mais ne touche ni aux réglages ni au tirage
    const draw = (await ev('/draw', 'POST', { format: 'TMC', confirm: true })).body
    const m = draw.matches.find((x: { status: string }) => x.status === 'READY')
    const scored = await asAdjoint(`/matches/${m.id}/score`, 'PUT', {
      score: [{ a: 9, b: 5 }],
      version: m.version,
      operationId: randomUUID(),
    })
    expect(scored.body).toMatchObject({ status: 'FINISHED' })
    expect((await asAdjoint('', 'PATCH', { name: 'Piraté' })).status).toBe(403)
    expect(
      (await asAdjoint(`/events/${eventId}/draw`, 'POST', { format: 'TMC', confirm: true })).status,
    ).toBe(403)

    // Journal : qui a fait quoi
    const log = (await req('/log')).body as { action: string; userName: string }[]
    expect(log.find((l) => l.action === 'match.SCORE')?.userName).toBe('Adjoint démo')
    expect(log.map((l) => l.action)).toEqual(
      expect.arrayContaining(['referee.invited', 'referee.joined']),
    )

    // Retrait en un geste : refusé dès la requête suivante
    expect((await req('/referees/adjoint-demo', 'DELETE')).status).toBe(200)
    expect((await asAdjoint('/referees')).status).toBe(403)
    expect((await req('/referees/jap-demo', 'DELETE')).status).toBe(404)
  })
})
