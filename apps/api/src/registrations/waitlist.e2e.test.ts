import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { RegistrationsService } from './registrations.service'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Liste d'attente automatique (PJA-55), licences 84… */
describe.skipIf(!hasDatabase)('Liste d’attente (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId: string
  let eventId: string

  const post = async (path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return (await res.json()) as AnyBody
  }
  const register = (n: number, ranking = 500) =>
    post(`/public/events/${eventId}/registrations`, {
      players: [0, 1].map((k) => ({
        licence: `84${String(n * 2 + k).padStart(5, '0')}`,
        firstName: 'Attente',
        lastName: `Paire ${n}${k}`,
        sex: 'M',
        birthYear: 1990,
        ranking,
      })),
      email: `capitaine${n}@example.test`,
      phone: '0600000000',
      availability: '',
      consent: true,
      website: '',
      elapsedMs: 20_000,
    })
  const token = (url: string) => url.split('/').pop() ?? ''
  const regs = () =>
    prisma.registration.findMany({ where: { eventId }, orderBy: { createdAt: 'asc' } })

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
        name: 'Test liste d’attente',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
    // Deux places réservées : il en reste deux au tableau
    await prisma.event.update({ where: { id: eventId }, data: { blockedSpots: 2 } })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '84' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '84' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('deux désistements simultanés : deux offres, jamais la même place deux fois', async () => {
    const urls: string[] = []
    for (const n of [0, 1, 2, 3]) urls.push((await register(n)).manageUrl)
    expect((await regs()).map((r) => r.status)).toEqual([
      'CONFIRMED',
      'CONFIRMED',
      'WAITLIST',
      'WAITLIST',
    ])
    await Promise.all(
      [urls[0], urls[1]].map((u) => post(`/public/registrations/${token(u ?? '')}/withdraw`)),
    )
    const after = await regs()
    expect(after.map((r) => r.status)).toEqual(['WITHDRAWN', 'WITHDRAWN', 'CONFIRMED', 'CONFIRMED'])
    // Offre à confirmer dans le délai de l'épreuve (24 h par défaut)
    for (const r of after.slice(2)) {
      const hours = ((r.offerExpiresAt?.getTime() ?? 0) - Date.now()) / 3_600_000
      expect(hours).toBeGreaterThan(23.9)
    }

    // La paire 2 confirme ; l'offre de la paire 3 expire et la place passe à la suivante
    const confirmed = await post(`/public/registrations/${token(urls[2] ?? '')}/confirm`)
    expect(confirmed).toMatchObject({ status: 'CONFIRMED', offerExpiresAt: null })
    await register(4)
    const late = after[3]
    await prisma.registration.update({
      where: { id: late?.id },
      data: { offerExpiresAt: new Date(Date.now() - 1000) },
    })
    await app.get(RegistrationsService).expireOffer(late?.id ?? '')
    const final = await regs()
    expect(final.map((r) => r.status)).toEqual([
      'WITHDRAWN',
      'WITHDRAWN',
      'CONFIRMED',
      'WITHDRAWN',
      'CONFIRMED',
    ])
    expect(final[4]?.offerExpiresAt).not.toBeNull()
    const logs = await prisma.tournamentLog.findMany({
      where: { tournamentId, action: { startsWith: 'waitlist.' } },
    })
    expect(logs.map((l) => l.action).sort()).toEqual([
      'waitlist.offer_confirmed',
      'waitlist.offer_expired',
      'waitlist.promoted',
      'waitlist.promoted',
      'waitlist.promoted',
    ])
  })

  it('ordre par poids de paire quand le JAP le choisit', async () => {
    const res = await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({ waitlistOrder: 'WEIGHT', offerHours: 0 }),
    })
    expect(res.status).toBe(200)
    expect(await register(5, 900)).toMatchObject({ waitlistRank: 1 })
    // Plus forte (poids 200 < 1800) : passe devant malgré son inscription plus tardive
    expect((await register(6, 100)).waitlistRank).toBe(1)
    const waiting = (await regs()).filter((r) => r.status === 'WAITLIST')
    expect(waiting.map((r) => r.waitlistRank)).toEqual([2, 1])
  })
})
