import { afterAll, describe, expect, it } from 'vitest'
import { PushService } from '../push/push.service'
import { hasDatabase, testPrisma } from '../test/db'
import { PurgeService } from './purge.service'

/**
 * Jeu de données daté de 2024-2025 (licences 87…) et purge à la date du jour : seules ces lignes
 * de test ont plus de 24 mois dans une base créée depuis, rien d'autre n'est concerné.
 */
describe.skipIf(!hasDatabase)('Purge RGPD (base du seed)', () => {
  const prisma = testPrisma()
  const service = new PurgeService(prisma as never, {} as never, new PushService(prisma as never))
  const ids: string[] = []
  const playerIds: string[] = []

  /** Tournoi archivé à une date donnée, avec une paire de deux joueurs. */
  async function archived(at: Date, n: number) {
    const season = await prisma.season.findFirstOrThrow()
    const t = await prisma.tournament.create({
      data: {
        code: `PURG${n}X`,
        clubId: 'club-demo',
        name: `Purge ${n}`,
        startsOn: at,
        endsOn: at,
        rulesVersion: '2026-2027',
        status: 'ARCHIVED',
        archivedAt: at,
        events: {
          create: {
            seasonId: season.id,
            category: 'P100',
            gender: 'MEN',
            matchFormat: 'D2',
            maxTeams: 4,
          },
        },
      },
      include: { events: true },
    })
    ids.push(t.id)
    const players = await Promise.all(
      [0, 1].map((k) =>
        prisma.player.create({
          data: {
            clubId: 'club-demo',
            licence: `87${n}${k}`,
            firstName: 'Ancien',
            lastName: `Joueur${n}${k}`,
            sex: 'M',
            email: `ancien${n}${k}@example.test`,
            updatedAt: at,
          },
        }),
      ),
    )
    const team = await prisma.team.create({
      data: {
        createdAt: at,
        members: { create: players.map((p, position) => ({ playerId: p.id, position })) },
      },
    })
    await prisma.registration.create({
      data: {
        eventId: t.events[0]?.id ?? '',
        teamId: team.id,
        status: 'CONFIRMED',
        contactEmail: `capitaine${n}@example.test`,
      },
    })
    playerIds.push(...players.map((p) => p.id))
    return { t, players }
  }

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: { in: ids } } })
    await prisma.team.deleteMany({ where: { members: { some: { playerId: { in: playerIds } } } } })
    await prisma.player.deleteMany({ where: { id: { in: playerIds } } })
    await prisma.$disconnect()
  })

  it('anonymise les tournois archivés depuis plus de 24 mois en gardant les résultats, garde les récents intacts', async () => {
    const now = new Date()
    const monthsAgo = (m: number) => new Date(now.getFullYear(), now.getMonth() - m, 15)
    const old = await archived(monthsAgo(30), 1)
    const recent = await archived(monthsAgo(18), 2)
    // Abonnement push d'un tournoi fini : purgé ; celui d'un tournoi à venir : gardé (PJA-61)
    const tokens = ['ExponentPushToken[purge-old]', 'ExponentPushToken[purge-new]']
    await prisma.pushToken.createMany({
      data: [
        { token: tokens[0] ?? '', platform: 'ios', expiresAt: new Date(now.getTime() - 1000) },
        {
          token: tokens[1] ?? '',
          platform: 'ios',
          expiresAt: new Date(now.getTime() + 86_400_000),
        },
      ],
    })
    await service.purge(now)
    expect(
      (await prisma.pushToken.findMany({ where: { token: { in: tokens } } })).map((t) => t.token),
    ).toEqual([tokens[1]])
    await prisma.pushToken.deleteMany({ where: { token: { in: tokens } } })

    // Ancien tournoi : gardé, résultats conservés, joueurs anonymisés, contacts effacés
    const kept = await prisma.tournament.findUniqueOrThrow({ where: { id: old.t.id } })
    expect(kept.anonymizedAt).not.toBeNull()
    expect(await prisma.registration.count({ where: { event: { tournamentId: old.t.id } } })).toBe(
      1,
    )
    const anon = await prisma.player.findMany({
      where: { id: { in: old.players.map((p) => p.id) } },
    })
    expect(anon).toHaveLength(2)
    for (const p of anon)
      expect(p).toMatchObject({
        firstName: 'Joueur',
        lastName: 'anonymisé',
        email: null,
        hideName: true,
        licence: `anon-${p.id}`,
      })
    expect(
      (await prisma.registration.findFirstOrThrow({ where: { event: { tournamentId: old.t.id } } }))
        .contactEmail,
    ).toBeNull()
    // Une seconde purge ne refait rien
    expect((await service.purge(now)).tournaments).toBe(0)
    expect(await prisma.tournament.findUnique({ where: { id: recent.t.id } })).not.toBeNull()
    expect(
      await prisma.player.count({ where: { id: { in: recent.players.map((p) => p.id) } } }),
    ).toBe(2)
  })
})
