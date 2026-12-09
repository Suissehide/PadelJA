import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { LIVE, type LiveEvent, type WatchAck } from '@padelja/shared'
import { io, type Socket } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Temps réel (base du seed)', () => {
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

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    const res = await fetch(`${base}/clubs/club-demo/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test temps réel',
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
          licence: String(9_900_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Cl${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  })

  const sockets: Socket[] = []
  const connect = (devUserId?: string) => {
    const s = io(base, { auth: devUserId ? { devUserId } : {}, transports: ['websocket'] })
    sockets.push(s)
    return s
  }
  const watch = (s: Socket, channel: 'ja' | 'public', since?: number) =>
    s.emitWithAck(LIVE.WATCH, { tournamentId, channel, since }) as Promise<WatchAck>
  const next = (s: Socket) => new Promise<LiveEvent>((resolve) => s.once(LIVE.EVENT, resolve))

  afterAll(async () => {
    for (const s of sockets) s.close()
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '99' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '99' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('canal JA authentifié, canal public filtré, rattrapage après coupure', async () => {
    const ja = connect('jap-demo')
    const pub = connect()
    const anonymousJa = connect()
    expect(await watch(anonymousJa, 'ja')).toEqual({ ok: false })
    expect(await watch(ja, 'ja')).toMatchObject({ ok: true })
    expect(await watch(pub, 'public')).toMatchObject({ ok: true })

    // Planning enregistré : les deux canaux reçoivent l'événement
    const both = Promise.all([next(ja), next(pub)])
    await req('/schedule', 'PUT', { slots: [] })
    const [a, b] = await both
    expect(a).toMatchObject({ type: 'schedule.changed', tournamentId })
    expect(b.seq).toBe(a.seq)

    // Pointage : canal JA seulement
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    const list = (await req('/convocations')).body as { teams: { teamId: string }[] }
    let publicGot = false
    pub.once(LIVE.EVENT, () => {
      publicGot = true
    })
    const got = next(ja)
    await req('/convocations/check-in', 'POST', { teamId: list.teams[0]?.teamId, present: true })
    expect(await got).toMatchObject({ type: 'checkin', ja: true })
    await new Promise((r) => setTimeout(r, 200))
    expect(publicGot).toBe(false)

    // Coupure : un nouveau client rattrape depuis son dernier numéro
    const again = connect('jap-demo')
    const ack = await watch(again, 'ja', a.seq)
    expect(ack).toMatchObject({ ok: true, reset: false })
    if (ack.ok) expect(ack.missed.map((e) => e.type)).toEqual(['checkin'])
    const pubAck = await watch(connect(), 'public', a.seq)
    if (pubAck.ok) expect(pubAck.missed).toEqual([])
  })

  it('page publique : ordre de jeu, tableau, nom des moins de 15 ans masqué', async () => {
    await prisma.tournament.update({ where: { id: tournamentId }, data: { status: 'IN_PROGRESS' } })
    const { code } = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })
    await prisma.player.updateMany({
      where: { licence: '9900000' },
      data: { birthYear: new Date().getFullYear() - 12 },
    })
    const res = await fetch(`${base}/public/tournaments/${code}/live`)
    expect(res.status).toBe(200)
    const view = (await res.json()) as AnyBody
    expect(view.tournament.id).toBe(tournamentId)
    expect(view.events[0].draw.matches.length).toBeGreaterThan(0)
    const names = JSON.stringify(view)
    expect(names).toContain('Test C.')
    expect(names).not.toContain('CL00')
  })

  it('joueur opposé à l’affichage : « Joueur masqué » en public, nom gardé pour le JAP (PJA-52)', async () => {
    const { code } = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })
    const list = (await ev('/registrations')).body as AnyBody
    const reg = list.registrations.find((r: AnyBody) =>
      r.players.some((p: AnyBody) => p.licence === '9900001'),
    )
    const position = reg.players.findIndex((p: AnyBody) => p.licence === '9900001') + 1
    const saved = await ev(`/registrations/${reg.id}/players/${position}/hide-name`, 'PUT', {
      hideName: true,
    })
    expect(saved.status).toBe(200)
    const updated = (saved.body as AnyBody).registrations
      .flatMap((r: AnyBody) => r.players)
      .find((p: AnyBody) => p.licence === '9900001')
    expect(updated.hideName).toBe(true)

    const pub = JSON.stringify(
      await (await fetch(`${base}/public/tournaments/${code}/live`)).json(),
    )
    expect(pub).toContain('Joueur masqué')
    expect(pub).not.toContain('CL01')
    expect(pub).not.toContain('CL00')
    const ja = JSON.stringify((await ev('/draw')).body)
    expect(ja).toContain('CL01')
    expect(ja).toContain('CL00')
  })
})
