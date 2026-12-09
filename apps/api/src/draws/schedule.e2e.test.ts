import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import type { ScheduleView } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

describe.skipIf(!hasDatabase)('Planning (base du seed)', () => {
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
        name: 'Test planning',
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
          licence: String(9_700_000 + i * 2 + k),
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
      where: { members: { some: { player: { licence: { startsWith: '97' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '97' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('matchs avec dépendances et finale, enregistrement des créneaux et verrous', async () => {
    await ev('/draw', 'POST', { format: 'TMC', confirm: true })
    const view = (await req('/schedule')).body as ScheduleView
    expect(view.dayStartsAt).toBe('09:00')
    expect(view.matches).toHaveLength(4)
    const [sf1, sf2] = view.matches.filter((m) => m.after.length === 0)
    const final = view.matches.find((m) => m.final)
    expect(final?.after.sort()).toEqual([sf1?.id, sf2?.id].sort())
    expect(view.matches.every((m) => m.durationMin > 0 && m.eventLabel === 'P100 M')).toBe(true)

    const court = await prisma.court.findFirstOrThrow({ where: { club: { id: 'club-demo' } } })
    const saved = await req('/schedule', 'PUT', {
      slots: [
        {
          matchId: final?.id,
          courtId: court.id,
          scheduledAt: '2027-02-06T16:00:00.000Z',
          locked: true,
        },
      ],
    })
    expect(saved.status).toBe(200)
    const f = (saved.body as ScheduleView).matches.find((m) => m.final)
    expect(f).toMatchObject({
      courtId: court.id,
      scheduledAt: '2027-02-06T16:00:00.000Z',
      locked: true,
    })

    const asAssistant = await fetch(`${base}/tournaments/${tournamentId}/schedule`, {
      method: 'PUT',
      body: JSON.stringify({ slots: [] }),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'adjoint-demo' },
    })
    expect(asAssistant.status).toBe(403)
  })

  it('disponibilités structurées transmises au planning, pas à la vue publique (PJA-118)', async () => {
    const regs = (await ev('/registrations')).body.registrations as { id: string; teamId: string }[]
    const first = regs[0] as { id: string; teamId: string }
    const slots = {
      week: [[], [], [], [], [], [{ from: '09:00', to: '12:00' }], []],
      exceptions: [{ date: '2027-02-07', slots: [] }],
    }
    const set = await ev(`/registrations/${first.id}/availability`, 'PUT', {
      availabilitySlots: slots,
    })
    expect(set.status).toBe(200)
    expect(
      set.body.registrations.find((r: { id: string }) => r.id === first.id).availabilitySlots,
    ).toEqual(slots)
    const view = (await req('/schedule')).body as ScheduleView
    expect(view.availability?.[first.teamId]).toEqual(slots)
    expect(
      (
        await ev(`/registrations/${first.id}/availability`, 'PUT', {
          availabilitySlots: { week: [] },
        })
      ).status,
    ).toBe(400)
  })

  it('indisponibilités des pistes préparées avant le tournoi (PJA-119)', async () => {
    const view = (await req('/schedule')).body as ScheduleView
    const courtId = view.courts[0]?.id ?? 'x'
    const closures = [{ courtId, date: '2027-02-06', from: '12:00', to: '14:00' }]
    const saved = await req('/schedule/court-closures', 'PUT', { closures })
    expect(saved.status).toBe(200)
    expect(saved.body.courtClosures).toEqual(closures)
    // Hors quart d'heure ou fin avant le début : refusé
    expect(
      (
        await req('/schedule/court-closures', 'PUT', {
          closures: [{ ...closures[0], from: '12:10' }],
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await req('/schedule/court-closures', 'PUT', {
          closures: [{ ...closures[0], to: '11:00' }],
        })
      ).status,
    ).toBe(400)
  })
})
