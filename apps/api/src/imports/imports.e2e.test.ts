import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

type Diff = {
  added: { key: string }[]
  removed: { key: string; label: string }[]
  changed: { key: string; changes: string[] }[]
  conflicts: { key: string; reason: string }[]
  unchanged: number
}

const player = (n: number, ranking: number | null = 100 + n) => ({
  licence: String(9_200_000 + n),
  lastName: `IMPORT${n}`,
  firstName: 'Test',
  sex: null,
  birthYear: 1990,
  ranking,
})
const pair = (n: number, status = 'MAIN', ranking?: number) => ({
  key: 'ignorée',
  status,
  players: [player(2 * n, ranking), player(2 * n + 1)],
})
const key = (n: number) => `${9_200_000 + 2 * n}-${9_200_000 + 2 * n + 1}`

describe.skipIf(!hasDatabase)('Import MOJA : aperçu, synchro, saisies manuelles protégées', () => {
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  const prisma = testPrisma()

  const send = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    })
    return { status: res.status, body: await res.json() }
  }
  const file = (pairs: unknown[], accept?: string[]) => ({
    fileName: 'inscrits.xlsx',
    template: 'moja-paires-v1',
    pairs,
    accept,
  })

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
        name: 'Test import',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [{ category: 'P250', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 }],
        origin: { source: 'MOJA', sourceUrl: 'export-moja.xlsx' },
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '92' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '92' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('premier import : aperçu puis application, statuts et liste d’attente repris', async () => {
    const pairs = [
      pair(1),
      pair(2),
      pair(3),
      pair(4),
      pair(5, 'QUALIFYING'),
      pair(6, 'WAITLIST'),
      pair(7, 'WAITLIST'),
    ]
    const preview = (await send(`/events/${eventId}/imports/preview`, file(pairs))).body as Diff
    expect(preview.added).toHaveLength(7)
    expect(await prisma.registration.count({ where: { eventId } })).toBe(0)
    const applied = await send(`/events/${eventId}/imports`, file(pairs))
    expect(applied.status).toBe(201)
    const regs = await prisma.registration.findMany({
      where: { eventId },
      orderBy: { waitlistRank: 'asc' },
    })
    expect(regs.filter((r) => r.status === 'CONFIRMED')).toHaveLength(4)
    expect(regs.filter((r) => r.status === 'WAITLIST').map((r) => r.waitlistRank)).toEqual([1, 2])
  })

  it('origine tracée : tournoi et inscriptions importés portent source et fetchedAt (PJA-83)', async () => {
    const t = await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })
    expect(t).toMatchObject({ source: 'MOJA', sourceUrl: 'export-moja.xlsx' })
    const regs = await prisma.registration.findMany({ where: { eventId } })
    expect(regs.length).toBeGreaterThan(0)
    for (const r of regs) {
      expect(r.source).toBe('MOJA')
      expect(r.fetchedAt).toBeInstanceOf(Date)
    }
  })

  it('réimport après 2 désistements : seuls ces 2 changements ; la WC manuelle n’est pas écrasée', async () => {
    // Le JAP passe la paire 3 en WC à la main
    const list = await fetch(
      `${base}/tournaments/${tournamentId}/events/${eventId}/registrations`,
      {
        headers: { 'x-dev-user-id': 'jap-demo' },
      },
    ).then(
      (r) =>
        r.json() as Promise<{ registrations: { id: string; players: { licence: string }[] }[] }>,
    )
    const third = list.registrations.find((r) =>
      r.players.some((p) => p.licence === String(9_200_006)),
    )
    await fetch(
      `${base}/tournaments/${tournamentId}/events/${eventId}/registrations/${third?.id}/status`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
        body: JSON.stringify({ status: 'WILDCARD' }),
      },
    )

    // Désistement des paires 1 et 2 dans MOJA
    const pairs = [
      pair(3),
      pair(4),
      pair(5, 'QUALIFYING'),
      pair(6, 'WAITLIST'),
      pair(7, 'WAITLIST'),
    ]
    const diff = (await send(`/events/${eventId}/imports/preview`, file(pairs))).body as Diff
    expect(diff.removed.map((l) => l.key).sort()).toEqual([key(1), key(2)])
    expect(diff.added).toHaveLength(0)
    expect(diff.changed).toHaveLength(0)
    expect(diff.conflicts.map((c) => c.key)).toEqual([key(3)])
    expect(diff.unchanged).toBe(4)

    await send(`/events/${eventId}/imports`, file(pairs))
    const reg3 = await prisma.registration.findUnique({ where: { id: third?.id } })
    expect(reg3?.status).toBe('WILDCARD')
    expect(await prisma.registration.count({ where: { eventId, status: 'WITHDRAWN' } })).toBe(2)
  })

  it('validation ligne par ligne, classement modifié, historique et journal', async () => {
    const pairs = [
      pair(3),
      pair(4, 'MAIN', 50),
      pair(5, 'QUALIFYING'),
      pair(6, 'WAITLIST'),
      pair(7, 'WAITLIST'),
      pair(8),
      pair(9),
    ]
    const diff = (await send(`/events/${eventId}/imports/preview`, file(pairs))).body as Diff
    expect(diff.changed[0]?.changes[0]).toMatch(/classement 108 → 50/)
    expect(diff.added).toHaveLength(2)
    const res = await send(`/events/${eventId}/imports`, file(pairs, [key(8)]))
    expect((res.body as { diff: Diff }).diff.added.map((l) => l.key)).toEqual([key(8)])
    const keys = await prisma.registration.count({ where: { eventId } })
    expect(keys).toBe(8)
    const jobs = (await send('/imports')).body as { status: string }[]
    expect(jobs).toHaveLength(3)
    expect(
      await prisma.tournamentLog.count({ where: { tournamentId, action: 'import.applied' } }),
    ).toBe(3)
  })
})
