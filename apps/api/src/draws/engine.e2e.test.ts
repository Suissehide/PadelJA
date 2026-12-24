import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { DrawView, PoolsView, TournamentRanking } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

/** Épreuves jouées de bout en bout par l'API : effectifs impairs, forfaits, corrections, sortie de poules. */
describe.skipIf(!hasDatabase)('Moteur de tournoi de bout en bout (base du seed)', () => {
  let app: INestApplication
  let base = ''
  const created: string[] = []
  const prisma = testPrisma()

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: { in: created } } })
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '92' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '92' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  const send = async (
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<{ status: number; body: AnyBody }> => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: await res.json() }
  }

  /** Épreuve de `n` paires classées de la plus forte à la plus faible. */
  async function setup(n: number, category = 'P100') {
    const t = (
      await send('/clubs/club-demo/tournaments', 'POST', {
        name: `Test moteur ${n}`,
        startsOn: '2027-02-06',
        endsOn: '2027-02-06',
        courtIds: [],
        events: [{ category, gender: 'MEN', matchFormat: 'D2', maxTeams: n }],
      })
    ).body
    created.push(t.id)
    const root = `/tournaments/${t.id}`
    const ev = `${root}/events/${t.events[0].id}`
    for (let i = 0; i < n; i++)
      await send(`${ev}/registrations`, 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(9_200_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Mo${i}${k}`,
          sex: 'M',
          ranking: 5000 + i * 50 + k,
        })),
      })
    await send(`${ev}/registrations/seeding`, 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    const op = (m: { version: number }) => ({ version: m.version, operationId: randomUUID() })
    const score = (m: { id: string; version: number }, a: number, b: number) =>
      send(`${root}/matches/${m.id}/score`, 'PUT', { ...op(m), score: [{ a, b }] })
    const draw = async () => (await send(`${ev}/draw`)).body as DrawView
    const pools = async () => (await send(`${ev}/pools`)).body as PoolsView
    const ranking = async () =>
      ((await send(`${root}/ranking`)).body as TournamentRanking).events[0] as NonNullable<
        TournamentRanking['events'][0]
      >
    /** Joue tout ce qui est prêt, la paire A gagne. */
    const playAll = async () => {
      for (let i = 0; i < 10; i++) {
        const ready = (await draw()).matches.filter((m) => m.status === 'READY')
        if (!ready.length) return
        for (const m of ready) expect((await score(m, 9, 4)).status).toBe(200)
      }
    }
    return { root, ev, op, score, draw, pools, ranking, playAll }
  }

  it.each([5, 6, 7, 9, 11])('TMC à %i paires : toutes classées, rangs de 1 à N', async (n) => {
    const t = await setup(n)
    expect((await send(`${t.ev}/draw`, 'POST', { format: 'TMC', confirm: true })).status).toBe(201)
    await t.playAll()
    const r = await t.ranking()
    expect(r.problems).toEqual([])
    expect(r.rows.map((x) => x.from)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
  })

  it('W.O. non justifié en demi-finale : 8e, sans match de classement, réintégrable', async () => {
    const t = await setup(8)
    await send(`${t.ev}/draw`, 'POST', { format: 'TMC', confirm: true })
    for (const m of (await t.draw()).matches.filter((x) => x.round === 1)) await t.score(m, 9, 4)
    const semi = (await t.draw()).matches.find((m) => m.section === '1-4')
    if (!semi) throw new Error('pas de demi-finale')
    const wo = await send(`${t.root}/matches/${semi.id}/walkover`, 'POST', {
      ...t.op(semi),
      winner: 'a',
      kind: 'WALKOVER',
      justified: false,
    })
    expect(wo.status).toBe(201)
    await t.playAll()
    const r = await t.ranking()
    expect(r.problems).toEqual([])
    expect(r.rows.map((x) => x.from)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(r.rows[7]?.teamId).toBe(semi.teamBId)
    const small = (await t.draw()).matches.find((m) => m.section === '3-4')
    expect(small).toMatchObject({ status: 'WALKOVER', walkover: 'W.O. · non justifié' })
  })

  it('correction d’un score : paire remplacée, saisie périmée refusée, match en cours protégé', async () => {
    const t = await setup(4)
    await send(`${t.ev}/draw`, 'POST', { format: 'TMC', confirm: true })
    const [m1, m2] = (await t.draw()).matches.filter((m) => m.round === 1)
    if (!m1 || !m2) throw new Error('premier tour vide')
    await t.score(m1, 9, 4)
    await t.score(m2, 9, 4)
    const find = async (section: string) =>
      (await t.draw()).matches.find((m) => m.section === section && m.round === 2) as NonNullable<
        DrawView['matches'][0]
      >
    const old = await find('1-2')
    const fresh = (await t.draw()).matches.find((m) => m.id === m1.id)
    await t.score(fresh ?? m1, 4, 9)
    const now = await find('1-2')
    expect(now.teamAId).toBe(m1.teamBId)
    // Un autre appareil avait encore l'ancienne finale : son score est refusé
    expect((await t.score(old, 9, 0)).body.code).toBe('VERSION_CONFLICT')
    // Finale lancée : corriger la demi-finale est refusé
    await prisma.match.update({ where: { id: now.id }, data: { status: 'IN_PROGRESS' } })
    const again = (await t.draw()).matches.find((m) => m.id === m1.id)
    const refused = await t.score(again ?? m1, 9, 4)
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('DOWNSTREAM_STARTED')
    expect((await find('1-2')).teamAId).toBe(m1.teamBId)
  })

  it('annuler un résultat efface son score', async () => {
    const t = await setup(4)
    await send(`${t.ev}/draw`, 'POST', { format: 'TMC', confirm: true })
    const m = (await t.draw()).matches.find((x) => x.status === 'READY')
    if (!m) throw new Error('aucun match prêt')
    const done = (await t.score(m, 9, 4)).body
    const back = await send(`${t.root}/matches/${m.id}/reset`, 'POST', t.op(done))
    expect(back.body).toMatchObject({ status: 'READY', score: null, winnerId: null })
  })

  it('poules puis tableau : seuls les 2 premiers entrent, même tournoi en cours', async () => {
    const t = await setup(11)
    await send(`${t.ev}/pools`, 'POST', {})
    const generate = () => send(`${t.ev}/draw`, 'POST', { format: 'TMC', confirm: true })
    expect((await generate()).body.code).toBe('POOLS_NOT_FINISHED')
    for (const status of [
      'REGISTRATION_OPEN',
      'REGISTRATION_CLOSED',
      'DRAWS_PUBLISHED',
      'IN_PROGRESS',
    ])
      expect((await send(`${t.root}/status`, 'POST', { status })).status).toBeLessThan(300)
    // La moins bien classée gagne toujours ; la 1re paire de la poule A est absente sans excuse
    const before = await t.pools()
    const absent = before.pools[0]?.teams[0]?.teamId as string
    await send(`${t.ev}/draw/forfeit`, 'POST', { teamId: absent, justified: false })
    for (const p of (await t.pools()).pools)
      for (const m of p.matches.filter((x) => x.status === 'READY'))
        expect((await t.score(m, 4, 9)).status).toBe(200)

    expect((await generate()).status).toBe(201)
    const pools = await t.pools()
    const top = pools.pools.map((p) => p.standings.slice(0, 2).map((s) => s.teamId))
    const d = await t.draw()
    expect(d.size).toBe(8)
    const inDraw = new Set(d.matches.flatMap((m) => [m.teamAId, m.teamBId]).filter(Boolean))
    expect(inDraw).toEqual(new Set(top.flat()))
    for (const [a, b] of top)
      expect(
        d.matches.some(
          (m) =>
            m.round === 1 &&
            [m.teamAId, m.teamBId].includes(a as string) &&
            [m.teamAId, m.teamBId].includes(b as string),
        ),
      ).toBe(false)

    // Correction d'un match de poule avant le tableau : les qualifiés suivent
    const pool = pools.pools[1]
    const second = pool?.standings[1]?.teamId as string
    const third = pool?.standings[2]?.teamId as string
    const duel = pool?.matches.find(
      (m) => [m.teamAId, m.teamBId].includes(second) && [m.teamAId, m.teamBId].includes(third),
    )
    if (!duel) throw new Error('match introuvable')
    const flip = (m: typeof duel, w: string) =>
      m.teamAId === w ? t.score(m, 9, 0) : t.score(m, 0, 9)
    expect((await flip(duel, third)).status).toBe(200)
    const entered = async () =>
      (await t.draw()).matches.some((m) => m.teamAId === third || m.teamBId === third)
    expect(await entered()).toBe(true)

    await t.playAll()
    // Tableau commencé : la même correction est refusée, rien ne bouge
    const late = (await t.pools()).pools[1]?.matches.find((m) => m.id === duel.id)
    expect((await flip(late ?? duel, second)).body.code).toBe('BRACKET_STARTED')
    expect(await entered()).toBe(true)

    const r = await t.ranking()
    expect(r.problems).toEqual([])
    expect(r.rows).toHaveLength(11)
    expect(r.rows.slice(0, 6).map((x) => x.from)).toEqual([1, 2, 3, 4, 5, 6])
    expect(r.rows.find((x) => x.teamId === absent)).toMatchObject({ points: 0 })
    expect(r.rows.at(-1)?.to).toBe(11)
  })
})
