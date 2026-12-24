import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { MailService } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any

/** Inscription en ligne (PJA-53), licences 86… */
describe.skipIf(!hasDatabase)('Inscription en ligne (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base: string
  let tournamentId: string
  let eventId: string
  let code: string

  const post = async (path: string, body?: unknown, languages = 'fr') => {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept-language': languages },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const get = async (path: string) => (await fetch(`${base}${path}`)).json() as Promise<AnyBody>
  const pair = (n: number, extra: object = {}) => ({
    players: [0, 1].map((k) => ({
      licence: `86${String(n * 2 + k).padStart(5, '0')}`,
      firstName: 'Paire',
      lastName: `En ligne ${n}${k}`,
      sex: 'M',
      birthYear: 1990,
      ranking: 500 + n,
    })),
    email: `capitaine${n}@example.test`,
    phone: '0600000000',
    availability: 'Pas avant 10 h',
    consent: true,
    website: '',
    elapsedMs: 20_000,
    ...extra,
  })
  const register = (body: unknown) => post(`/public/events/${eventId}/registrations`, body)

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
        name: 'Test inscriptions en ligne',
        startsOn: '2027-03-06',
        endsOn: '2027-03-06',
        courtIds: [],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
      }),
    })
    const t = (await res.json()) as { id: string; code: string; events: { id: string }[] }
    tournamentId = t.id
    code = t.code
    eventId = t.events[0]?.id ?? ''
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: 'REGISTRATION_OPEN' },
    })
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: String(tournamentId) } }) // jamais undefined : supprimerait tout
    await prisma.team.deleteMany({
      where: { members: { some: { player: { licence: { startsWith: '86' } } } } },
    })
    await prisma.player.deleteMany({ where: { licence: { startsWith: '86' } } })
    await prisma.$disconnect()
    await app?.close()
  })

  it('places restantes exactes, dernière place disputée par deux paires en même temps', async () => {
    let page = await get(`/public/tournaments/${code}/registration`)
    expect(page.events[0]).toMatchObject({ freeSpots: 4, waitlist: 0, open: true })

    // Anti-robot : champ caché rempli, formulaire envoyé trop vite
    expect((await register(pair(0, { website: 'spam' }))).status).toBe(400)
    expect((await register(pair(0, { elapsedMs: 500 }))).status).toBe(400)

    for (const n of [0, 1, 2]) {
      const r = await register(pair(n))
      expect(r.status).toBe(201)
      expect(r.body.status).toBe('CONFIRMED')
    }
    page = await get(`/public/tournaments/${code}/registration`)
    expect(page.events[0].freeSpots).toBe(1)

    const both = await Promise.all([register(pair(3)), register(pair(4))])
    expect(both.map((r) => r.status)).toEqual([201, 201])
    expect(both.map((r) => r.body.status).sort()).toEqual(['CONFIRMED', 'WAITLIST'])
    page = await get(`/public/tournaments/${code}/registration`)
    expect(page.events[0]).toMatchObject({ freeSpots: 0, waitlist: 1 })

    expect((await register(pair(0))).status).toBe(409)
  })

  it('langue de l’interface gardée à l’inscription, e-mail envoyé dans cette langue (PJA-101)', async () => {
    const send = vi.spyOn(app.get(MailService), 'send').mockResolvedValue(undefined as never)
    const path = `/public/events/${eventId}/registrations`
    expect((await post(path, pair(8), 'es-ES,es;q=0.9')).status).toBe(201)
    expect(send.mock.calls[0]?.[0].subject).toMatch(/^Inscripción .* · P100 Masculino$/)
    const reg = await prisma.registration.findFirstOrThrow({
      where: { eventId, contactEmail: 'capitaine8@example.test' },
    })
    expect(reg.locale).toBe('es')
    send.mockRestore()
    await prisma.registration.delete({ where: { id: reg.id } })
  })

  it('licence déjà connue du club : la fiche remplit le formulaire, sans contact ni nom masqué', async () => {
    // Paire 0 inscrite par le premier test : licence 8600000
    const known = await get(`/public/tournaments/${code}/players/8600000`)
    expect(known).toEqual({
      firstName: 'Paire',
      lastName: 'EN LIGNE 00',
      sex: 'M',
      birthYear: 1990,
      ranking: 500,
    })
    expect((await get(`/public/tournaments/${code}/players/8699999`)).code).toBe('NOT_FOUND')
    await prisma.player.update({
      where: { clubId_licence: { clubId: 'club-demo', licence: '8600000' } },
      data: { hideName: true },
    })
    expect((await get(`/public/tournaments/${code}/players/8600000`)).code).toBe('NOT_FOUND')
    await prisma.player.update({
      where: { clubId_licence: { clubId: 'club-demo', licence: '8600000' } },
      data: { hideName: false },
    })
  })

  it('lien de gestion : voir, modifier le contact, se désister sans compte', async () => {
    const reg = await prisma.registration.findFirstOrThrow({
      where: { eventId, status: 'CONFIRMED', manageToken: { not: null } },
    })
    const token = reg.manageToken ?? ''
    const managed = await get(`/public/registrations/${token}`)
    expect(managed).toMatchObject({ status: 'CONFIRMED', canChange: true, phone: '0600000000' })

    const res = await fetch(`${base}/public/registrations/${token}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'nouveau@example.test',
        phone: '0611111111',
        availability: '',
      }),
    })
    expect(((await res.json()) as AnyBody).phone).toBe('0611111111')

    const withdrawn = await post(`/public/registrations/${token}/withdraw`)
    expect(withdrawn.body.status).toBe('WITHDRAWN')
    // La paire en attente prend la place libérée
    const page = await get(`/public/tournaments/${code}/registration`)
    expect(page.events[0]).toMatchObject({ freeSpots: 0, waitlist: 0 })
    expect((await get('/public/registrations/inconnu-inconnu-inconnu')).code).toBe('NOT_FOUND')
  })

  it('retour à l’étape Paire : le renvoi modifie l’inscription, sa place est gardée', async () => {
    const reg = await prisma.registration.findFirstOrThrow({
      where: { eventId, status: 'CONFIRMED', manageToken: { not: null } },
      include: { team: { include: { members: { include: { player: true } } } } },
    })
    const token = reg.manageToken ?? ''
    const keep = reg.team.members.find((m) => m.position === 1)?.player
    const before = await prisma.registration.count({ where: { eventId } })
    const edited = pair(9, { replaceToken: token, email: 'modifie@example.test' })
    edited.players[0] = {
      licence: keep?.licence ?? '',
      firstName: keep?.firstName ?? '',
      lastName: keep?.lastName ?? '',
      sex: 'M',
      birthYear: 1990,
      ranking: 500,
    }
    const res = await register(edited)
    expect(res.status).toBe(201)
    expect(res.body.status).toBe('CONFIRMED')
    expect(res.body.manageUrl.endsWith(token)).toBe(true)
    expect(await prisma.registration.count({ where: { eventId } })).toBe(before)
    const after = await prisma.registration.findUniqueOrThrow({
      where: { id: reg.id },
      include: { team: { include: { members: { include: { player: true } } } } },
    })
    expect(after.contactEmail).toBe('modifie@example.test')
    expect(after.team.members.map((m) => m.player.licence).sort()).toEqual(
      [keep?.licence, edited.players[1]?.licence].sort(),
    )
    // Lien inconnu : refusé, rien n'est créé
    expect((await register(pair(10, { replaceToken: 'inconnu-inconnu-inconnu' }))).status).toBe(404)
  })

  it('paire hors catégorie : à valider, puis décision du JAP journalisée', async () => {
    const mixed = pair(6)
    mixed.players[1] = { ...mixed.players[1], sex: 'F' } as (typeof mixed.players)[number]
    const r = await register(mixed)
    expect(r.body.status).toBe('PENDING_VALIDATION')
    // N'occupe pas de place tant que le JAP n'a pas tranché
    expect((await get(`/public/tournaments/${code}/registration`)).events[0].freeSpots).toBe(0)

    const young = pair(7)
    young.players[0] = { ...young.players[0], birthYear: 2020 } as (typeof young.players)[number]
    expect((await register(young)).body.status).toBe('PENDING_VALIDATION')

    const jap = { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' }
    const regs = await (
      await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}/registrations`, {
        headers: jap,
      })
    ).json()
    const pending = (regs as AnyBody).registrations.filter(
      (x: AnyBody) => x.status === 'PENDING_VALIDATION',
    )
    expect(pending.map((x: AnyBody) => x.validationReasons[0])).toEqual([
      expect.stringMatching(/^Genre/),
      expect.stringMatching(/trop jeune/),
    ])
    const decide = async (id: string, body: object) =>
      (
        (await (
          await fetch(
            `${base}/tournaments/${tournamentId}/events/${eventId}/registrations/${id}/decision`,
            { method: 'POST', headers: jap, body: JSON.stringify(body) },
          )
        ).json()) as AnyBody
      ).registrations.find((x: AnyBody) => x.id === id)
    // Tableau complet : acceptée, elle passe en liste d'attente
    expect((await decide(pending[0].id, { accept: true })).status).toBe('WAITLIST')
    expect((await decide(pending[1].id, { accept: false, message: 'Trop jeune' })).status).toBe(
      'WITHDRAWN',
    )
    const logs = await prisma.tournamentLog.findMany({
      where: { tournamentId, action: { in: ['registration.validated', 'registration.refused'] } },
    })
    expect(logs).toHaveLength(2)
  })

  it('après la date limite, le formulaire est fermé et l’API refuse', async () => {
    const res = await fetch(`${base}/tournaments/${tournamentId}/events/${eventId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({ registrationClosesAt: new Date(Date.now() - 60_000).toISOString() }),
    })
    expect(res.status).toBe(200)
    const page = await get(`/public/tournaments/${code}/registration`)
    expect(page.events[0].open).toBe(false)
    const late = await register(pair(5))
    expect(late.status).toBe(409)
    expect(late.body.code).toBe('REGISTRATION_CLOSED')
  })

  it('recherche de tournois (PJA-97) : filtres, places restantes, agenda .ics', async () => {
    const found = (await get(
      '/public/tournaments?city=bordeaux&category=P100&gender=MEN',
    )) as AnyBody[]
    const mine = found.find((r) => r.tournament.code === code)
    expect(mine?.tournament.city).toBe('Bordeaux')
    expect(mine?.events[0]).toMatchObject({ label: 'P100 Messieurs', maxTeams: 4 })
    const page = await get(`/public/tournaments/${code}/registration`)
    expect(mine?.events[0].freeSpots).toBe(page.events[0].freeSpots)
    const other = (await get('/public/tournaments?city=lille')) as AnyBody[]
    expect(other.some((r) => r.tournament.code === code)).toBe(false)
    const women = (await get('/public/tournaments?gender=WOMEN&category=P100')) as AnyBody[]
    expect(women.some((r) => r.tournament.code === code)).toBe(false)
    const ics = await (await fetch(`${base}/public/tournaments/${code}/agenda.ics`)).text()
    expect(ics).toContain('DTSTART;VALUE=DATE:20270306')
    expect(ics).toContain('END:VCALENDAR')
  })
})
