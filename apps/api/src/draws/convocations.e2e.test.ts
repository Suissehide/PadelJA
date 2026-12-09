import type { INestApplication } from '@nestjs/common'
import { Test, type TestingModule } from '@nestjs/testing'
import type { ConvocationTeam, ScheduleView } from '@padelja/shared'

type ConvocationsList = { teams: ConvocationTeam[] }

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Convocations (base du seed)', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()
  const req = async (
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<{ status: number; body: AnyBody }> => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: await res.json() }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)

  let moduleRef: TestingModule

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    const res = await fetch(`${base}/clubs/club-demo/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test convocations',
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
          licence: String(9_800_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Cl${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
          email: k === 0 ? `cl${i}@example.test` : null,
          phone: k === 0 ? '0600000000' : null,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '98' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '98' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('convoque, accusé de lecture, re-convocation quand l’horaire change', async () => {
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    const view = (await req('/schedule')).body as ScheduleView
    const sf = view.matches.find((m) => m.after.length === 0)
    const court = await prisma.court.findFirstOrThrow({ where: { club: { id: 'club-demo' } } })
    const slot = (at: string) => ({
      matchId: sf?.id,
      courtId: court.id,
      scheduledAt: at,
      locked: false,
    })
    await req('/schedule', 'PUT', { slots: [slot('2027-02-06T09:00:00.000Z')] })

    let list = (await req('/convocations')).body as ConvocationsList
    const team = list.teams.find((t) => t.teamId === sf?.teamAId)
    expect(team?.status).toBe('TODO')
    expect(team?.emails).toHaveLength(1)
    expect(list.teams.filter((t) => t.status === 'NONE')).toHaveLength(2)

    // Rappel de la veille : convoque les paires à faire, et rien de plus si la tâche est rejouée
    const { ConvocationsService } = await import('./convocations.service.js')
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_CLOSED' },
    })
    const service = moduleRef.get(ConvocationsService)
    const before = await prisma.convocation.count({ where: { tournamentId } })
    await service.remindTomorrow(new Date('2027-02-05T17:00:00Z'))
    const after = await prisma.convocation.count({ where: { tournamentId } })
    expect(after).toBeGreaterThan(before)
    await service.remindTomorrow(new Date('2027-02-05T17:00:00Z'))
    expect(await prisma.convocation.count({ where: { tournamentId } })).toBe(after)

    // Envoi différé (pg-boss) : programmé une seule fois, même demandé deux fois
    const later = {
      teamIds: [sf?.teamAId, sf?.teamBId],
      channel: 'EMAIL',
      sendAt: '2030-01-01T08:00:00.000Z',
    }
    expect((await req('/convocations', 'POST', later)).body).toEqual({
      scheduledFor: later.sendAt,
      sent: [],
    })
    await req('/convocations', 'POST', later)
    const jobs = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM pgboss.job WHERE name = 'convocations.send' AND data->>'tournamentId' = ${tournamentId}`
    expect(Number(jobs[0]?.n)).toBe(1)

    const sent = await req('/convocations', 'POST', {
      teamIds: [sf?.teamAId, sf?.teamBId],
      channel: 'EMAIL',
    })
    expect(sent.status).toBe(201)
    expect(sent.body.sent).toHaveLength(2)
    expect(sent.body.sent[0].text).toContain('Test convocations')
    expect(sent.body.sent[0].emails).toBe(1)

    const id = (sent.body.sent[0].url as string).split('/c/')[1]

    // Push (PJA-61) : l'appareil s'abonne depuis la page « ma paire » ; service Expo simulé
    const { PushService } = await import('../push/push.service.js')
    const push = moduleRef.get(PushService)
    const pushed: { to: string; title: string }[] = []
    push.transport = async (messages) => {
      pushed.push(...messages)
      return messages.map(() => ({ status: 'ok' }))
    }
    const device = { token: `ExponentPushToken[e2e-${tournamentId}]`, platform: 'ios' }
    const subscribe = (path: string) =>
      fetch(`${base}/public/convocations/${id}/push${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(device),
      })
    expect((await subscribe('')).status).toBe(204)
    const tick = () => new Promise((r) => setTimeout(r, 300))
    const pub = await fetch(`${base}/public/convocations/${id}`)
    expect(pub.status).toBe(200)
    expect(await pub.json()).toMatchObject({
      next: { changed: false, scheduledAt: '2027-02-06T09:00:00.000Z' },
      played: [],
    })
    list = (await req('/convocations')).body as ConvocationsList
    expect(list.teams.find((t) => t.teamId === sent.body.sent[0].teamId)?.status).toBe('READ')

    // Réponse du joueur, puis statut, moyen et commentaire posés par le JAP (PJA-120)
    const declined = await fetch(`${base}/public/convocations/${id}/response`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ response: 'DECLINED' }),
    })
    expect(((await declined.json()) as { response: string }).response).toBe('DECLINED')
    list = (await req('/convocations')).body as ConvocationsList
    const mine = list.teams.find((t) => t.teamId === sent.body.sent[0].teamId)
    expect(mine?.status).toBe('DECLINED')
    expect(mine?.respondedAt).not.toBeNull()
    const other = list.teams.find((t) => t.teamId !== mine?.teamId && t.match)
    list = (
      await req(`/convocations/teams/${other?.teamId}`, 'PUT', {
        status: 'CONFIRMED',
        channel: 'PHONE',
        comment: 'appelé à 9 h',
      })
    ).body as ConvocationsList
    expect(list.teams.find((t) => t.teamId === other?.teamId)).toMatchObject({
      status: 'CONFIRMED',
      channel: 'PHONE',
      comment: 'appelé à 9 h',
    })
    await req(`/convocations/teams/${mine?.teamId}`, 'PUT', { status: 'PENDING', channel: 'EMAIL' })
    list = (await req('/convocations')).body as ConvocationsList
    expect(list.teams.find((t) => t.teamId === mine?.teamId)?.status).toBe('READ')

    await req('/schedule', 'PUT', { slots: [slot('2027-02-06T10:00:00.000Z')] })
    await tick()
    expect(pushed.map((m) => m.title)).toEqual(['Horaire modifié'])
    list = (await req('/convocations')).body as ConvocationsList
    expect(list.teams.find((t) => t.teamId === sf?.teamAId)?.status).toBe('STALE')
    expect(
      (
        (await (await fetch(`${base}/public/convocations/${id}`)).json()) as {
          next: { changed: boolean }
        }
      ).next.changed,
    ).toBe(true)

    // Lancement sur une piste : en cours, piste occupée refusée pour un autre match
    const v2 = (await req('/schedule')).body as ScheduleView
    const [a, b] = v2.matches.filter((m) => m.after.length === 0)
    const start = (m: typeof a) =>
      fetch(`${base}/tournaments/${tournamentId}/matches/${m?.id}/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
        body: JSON.stringify({
          version: m?.version,
          operationId: `start-${m?.id}`,
          courtId: court.id,
        }),
      })
    const started = await start(a)
    expect(started.status).toBe(201)
    expect(await started.json()).toMatchObject({ status: 'IN_PROGRESS' })
    expect((await start(b)).status).toBe(409)
    await tick()
    expect(a?.id).toBe(sf?.id)
    expect(pushed.at(-1)).toMatchObject({ to: device.token, title: 'Votre match est appelé' })

    // Désabonnement en un geste
    expect((await subscribe('/unsubscribe')).status).toBe(204)
    expect(await prisma.pushToken.count({ where: { token: device.token } })).toBe(0)

    // QR du match (PJA-62) : une paire saisit, l'autre conteste, puis accord = score validé
    const sheets = (await req(`/events/${eventId}/score-sheets`)).body as {
      matchId: string
      url: string
      qr: string
    }[]
    const sheet = sheets.find((x) => x.matchId === b?.id)
    expect(sheet?.qr).toMatch(/^data:image\/png;base64,/)
    const token = String(sheet?.url.split('/score/')[1])
    const qr = (method: string, body?: unknown, t = token) =>
      fetch(`${base}/public/scores/${t}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    expect((await qr('GET', undefined, `${b?.id}.9999999999.faux`)).status).toBe(403)
    expect(await (await qr('GET')).json()).toMatchObject({ format: 'D2', proposedBy: null })
    const win = [{ a: 9, b: 5 }]
    const json = async (r: Promise<Response>) => (await r).json()
    expect(await json(qr('POST', { side: 'A', score: win }))).toEqual({ status: 'PENDING' })
    expect(
      await json(
        qr('POST', {
          side: 'B',
          score: [{ a: 7, b: 9 }],
        }),
      ),
    ).toEqual({ status: 'DISPUTED' })
    expect((await req('/score-proposals')).body).toMatchObject([
      { matchId: b?.id, dispute: true, proposedBy: 'B' },
    ])
    expect(
      await json(
        qr('POST', {
          side: 'A',
          score: [{ a: 7, b: 9 }],
        }),
      ),
    ).toEqual({
      status: 'VALIDATED',
    })
    expect(await prisma.match.findUniqueOrThrow({ where: { id: String(b?.id) } })).toMatchObject({
      status: 'FINISHED',
      proposedBy: null,
      scoreDispute: false,
    })
    expect((await qr('POST', { side: 'A', score: win })).status).toBe(409)
    expect((await req('/score-proposals')).body).toEqual([])

    // Lien expiré une semaine après la fin du tournoi (RGPD)
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { startsOn: new Date('2020-01-01'), endsOn: new Date('2020-01-01') },
    })
    const expired = await fetch(`${base}/public/convocations/${id}`)
    expect(((await expired.json()) as { code: string }).code).toBe('EXPIRED')
  })
})
