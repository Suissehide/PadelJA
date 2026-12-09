import { ConflictException } from '@nestjs/common'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { updateMatchVersioned } from './match-version'

describe.skipIf(!hasDatabase)('concurrence optimiste sur Match (base réelle)', () => {
  const prisma = testPrisma()
  let matchId = ''
  let clubId = ''

  beforeAll(async () => {
    const club = await prisma.club.create({
      data: { name: 'Test version', dpaVersion: 'test', dpaAcceptedAt: new Date() },
    })
    clubId = club.id
    const season = await prisma.season.upsert({
      where: { label: 'TEST' },
      update: {},
      create: { label: 'TEST', rulesVersion: 't', startsOn: new Date(), endsOn: new Date() },
    })
    const tournament = await prisma.tournament.create({
      data: {
        code: `T${Date.now().toString(36).toUpperCase().slice(-5)}`,
        clubId,
        name: 'Test',
        rulesVersion: '2026-2027',
        startsOn: new Date(),
        endsOn: new Date(),
      },
    })
    const event = await prisma.event.create({
      data: {
        tournamentId: tournament.id,
        seasonId: season.id,
        category: 'P100',
        gender: 'MEN',
        matchFormat: 'A1',
        drawFormat: 'TDL',
        maxTeams: 8,
      },
    })
    const stage = await prisma.stage.create({
      data: { eventId: event.id, type: 'BRACKET', name: 'Tableau', position: 0 },
    })
    matchId = (await prisma.match.create({ data: { stageId: stage.id, round: 1, order: 0 } })).id
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { clubId: String(clubId) } })
    await prisma.club.delete({ where: { id: clubId } })
    await prisma.$disconnect()
  })

  it('la seconde de deux mises à jour concurrentes est rejetée', async () => {
    const results = await Promise.allSettled([
      updateMatchVersioned(prisma, matchId, 0, { status: 'IN_PROGRESS' }),
      updateMatchVersioned(prisma, matchId, 0, { status: 'CALLED' }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(ConflictException)
    expect((await prisma.match.findUniqueOrThrow({ where: { id: matchId } })).version).toBe(1)
  })
})
