import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { MailContent } from '../mail/mail.service'
import { hasDatabase, testPrisma } from '../test/db'
import { clubKey } from './hosted-clubs.service'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type AnyBody = any

const JA = 'jap-demo'
const CLUB = 'autre-demo'
const NAME = 'Padel Hébergé Test'

it('le même club s’écrit de plusieurs façons', () => {
  expect(clubKey('Padel-Club de l’Océan')).toBe(clubKey('PADEL CLUB DE L OCEAN'))
  expect(clubKey('Padel Club 2')).not.toBe(clubKey('Padel Club 3'))
})

describe.skipIf(!hasDatabase)('JA sans club (PJA-134, base du seed)', () => {
  let app: INestApplication
  let base = ''
  let clubEmail = ''
  const sent: MailContent[] = []
  const prisma = testPrisma()

  const call = async (
    user: string,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: AnyBody }> => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }
  const player = (n: number, extra = {}) => ({
    licence: String(8_700_000 + n),
    firstName: 'Test',
    lastName: `Heb${n}`,
    sex: 'M',
    ranking: 100 + n,
    ...extra,
  })
  const host = async (courts = 2) =>
    (
      await call(JA, 'POST', '/clubs/hosted', {
        name: NAME,
        city: 'Biarritz',
        courts,
        termsAccepted: true,
      })
    ).body
  const tournament = async (clubId: string, day: string) => {
    const courtIds = (await call(JA, 'GET', `/clubs/${clubId}/courts`)).body.map(
      (c: AnyBody) => c.id,
    )
    const res = await call(JA, 'POST', `/clubs/${clubId}/tournaments`, {
      name: 'P100 sans club',
      startsOn: day,
      endsOn: day,
      courtIds,
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
    })
    expect(res.status).toBe(201)
    return res.body
  }
  const handover = async (clubId: string) => {
    const res = await call(JA, 'POST', `/clubs/${clubId}/handover`, { email: clubEmail })
    expect(res.status).toBe(201)
    return /token=([\w-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? ''
  }
  const cleanup = async () => {
    const clubs = { club: { name: { startsWith: NAME, mode: 'insensitive' as const } } }
    await prisma.tournament.deleteMany({ where: clubs })
    await prisma.team.deleteMany({ where: { members: { some: { player: clubs } } } })
    await prisma.club.deleteMany({
      where: { name: { startsWith: NAME, mode: 'insensitive' as const } },
    })
  }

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
    clubEmail = (await prisma.user.findUniqueOrThrow({ where: { id: CLUB } })).email
    await cleanup()
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('le JA ouvre un club provisoire avec ses pistes, sans droits d’administrateur', async () => {
    const refused = await call(JA, 'POST', '/clubs/hosted', { name: NAME, courts: 2 })
    expect(refused.status).toBe(400)
    const club = await host(3)
    expect(club).toMatchObject({ provisional: true, roles: ['JAP'] })
    const courts = (await call(JA, 'GET', `/clubs/${club.id}/courts`)).body
    expect(courts.map((c: AnyBody) => c.name)).toEqual(['Piste 1', 'Piste 2', 'Piste 3'])

    // Il corrige le nom, mais ni la marque, ni le paiement en ligne, ni l'abonnement
    expect((await call(JA, 'PATCH', `/clubs/${club.id}`, { name: `${NAME} bis` })).body.name).toBe(
      `${NAME} bis`,
    )
    expect((await call(JA, 'PATCH', `/clubs/${club.id}`, { subdomain: 'pris' })).status).toBe(403)
    expect((await call(JA, 'POST', `/clubs/${club.id}/payments/onboarding`)).status).toBe(403)
    expect((await call(JA, 'PATCH', '/clubs/club-demo', { name: 'Piraté' })).status).toBe(403)
    // Pas de page publique au nom d'un club qui n'a rien demandé
    expect((await call(CLUB, 'GET', `/public/clubs/${club.id}`)).status).toBe(404)

    // Vide, il disparaît quand le JA le quitte
    const me = (await call(JA, 'GET', '/me')).body.id
    expect((await call(JA, 'DELETE', `/clubs/${club.id}/members/${me}`)).body).toEqual([])
    expect(await prisma.club.count({ where: { id: club.id } })).toBe(0)
  })

  it('le tournoi va de l’import de l’entry list au classement, puis le club le reprend à son nom', async () => {
    const club = await host()
    const t = await tournament(club.id, '2027-03-06')
    const eventId = t.events[0].id
    const ev = `/tournaments/${t.id}/events/${eventId}`

    const body = {
      fileName: 'entry-list.csv',
      template: 'test',
      pairs: [0, 1, 2, 3].map((i) => ({
        key: `p${i}`,
        status: 'MAIN',
        players: [player(i * 2, { birthYear: 1990 }), player(i * 2 + 1, { birthYear: 1990 })],
      })),
    }
    const imported = await call(JA, 'POST', `${ev}/imports`, body)
    expect(imported.status).toBe(201)
    expect(imported.body.diff.added).toHaveLength(4)
    await call(JA, 'POST', `${ev}/registrations/seeding`, { ncRankMen: 13_026, ncRankWomen: 4_501 })
    let draw = (await call(JA, 'POST', `${ev}/draw`, { format: 'TMC', confirm: true })).body
    for (let i = 0; i < 20; i++) {
      const m = draw.matches.find((x: AnyBody) => x.status === 'READY')
      if (!m) break
      const res = await call(JA, 'PUT', `/tournaments/${t.id}/matches/${m.id}/score`, {
        score: [{ a: 9, b: 5 }],
        version: m.version,
        operationId: randomUUID(),
      })
      expect(res.status).toBe(200)
      draw = (await call(JA, 'GET', `${ev}/draw`)).body
    }
    const ranking = await call(JA, 'GET', `/tournaments/${t.id}/ranking`)
    expect(ranking.status).toBe(200)
    expect(ranking.body.events[0]).toMatchObject({ pairs: 4, problems: [] })
    expect(ranking.body.events[0].rows).toHaveLength(4)

    // Tant qu'il y a un tournoi, le JA ne peut pas laisser le club sans personne
    const me = (await call(JA, 'GET', '/me')).body.id
    expect((await call(JA, 'DELETE', `/clubs/${club.id}/members/${me}`)).body.code).toBe('LAST_JAP')

    const old = await handover(club.id)
    const token = await handover(club.id)
    expect((await call(CLUB, 'POST', '/invitations/preview', { token: old })).status).toBe(404)
    expect((await call(JA, 'POST', '/invitations/preview', { token })).status).toBe(403)
    const preview = await call(CLUB, 'POST', '/invitations/preview', { token })
    expect(preview.body).toMatchObject({ clubName: NAME, handover: true, tournaments: 1 })

    // Le club accepte le contrat, sinon rien ne bouge
    expect((await call(CLUB, 'POST', '/invitations/accept', { token })).body.code).toBe(
      'DPA_REQUIRED',
    )
    const taken = await call(CLUB, 'POST', '/invitations/accept', {
      token,
      handover: { dpaAccepted: true },
    })
    expect(taken.body).toMatchObject({ id: club.id, provisional: false })
    const list = (await call(CLUB, 'GET', `/clubs/${club.id}/tournaments`)).body
    expect(list.map((x: AnyBody) => x.id)).toEqual([t.id])
    const row = await prisma.club.findUniqueOrThrow({ where: { id: club.id } })
    expect(row.dpaAcceptedById).toBe(CLUB)
    expect(row.dpaVersion).not.toContain('ja')
    // Le lien ne sert qu'une fois ; le JA, prévenu, garde son tournoi
    expect(
      (await call(CLUB, 'POST', '/invitations/accept', { token, handover: { dpaAccepted: true } }))
        .status,
    ).toBe(404)
    expect(sent.at(-1)?.subject).toContain('a repris ses tournois')
    expect((await call(JA, 'GET', `/tournaments/${t.id}`)).status).toBe(200)
    await cleanup()
  })

  it('un club déjà inscrit récupère les tournois sans doublon de pistes ni de joueurs', async () => {
    const source = await host(2)
    await prisma.court.updateMany({
      where: { clubId: source.id, name: 'Piste 2' },
      data: { name: 'Central' },
    })
    const t = await tournament(source.id, '2026-10-03')
    const ev = `/tournaments/${t.id}/events/${t.events[0].id}`
    const reg = await call(JA, 'POST', `${ev}/registrations`, {
      status: 'CONFIRMED',
      players: [player(20), player(21)],
    })
    expect(reg.status).toBe(201)
    await prisma.player.updateMany({
      where: { clubId: source.id, licence: '8700020' },
      data: { hideName: true },
    })
    const piste1 = t.courtIds[0]
    await prisma.tournament.update({
      where: { id: t.id },
      data: {
        courtClosures: [{ courtId: piste1, date: '2026-10-03', from: '09:00', to: '10:00' }],
      },
    })
    await call(JA, 'POST', `/tournaments/${t.id}/referees`, { email: 'adjoint@padelja.dev' })

    // Le vrai club se crée : le JA est prévenu
    const before = sent.length
    const real = (
      await call(CLUB, 'POST', '/clubs', {
        name: NAME.toUpperCase(),
        city: 'biarritz',
        dpaAccepted: true,
      })
    ).body
    expect(sent.slice(before).map((m) => m.subject)).toEqual([`${NAME} est arrivé sur Padel JA`])
    await prisma.club.update({ where: { id: real.id }, data: { name: `${NAME} réel` } })
    const court = (await call(CLUB, 'POST', `/clubs/${real.id}/courts`, { name: 'PISTE 1' })).body
    const known = await prisma.player.create({
      data: {
        clubId: real.id,
        licence: '8700020',
        firstName: 'Test',
        lastName: 'Heb20',
        sex: 'M',
      },
    })

    const token = await handover(source.id)
    const preview = (await call(CLUB, 'POST', '/invitations/preview', { token })).body
    expect(preview.clubs.map((c: AnyBody) => c.id)).toContain(real.id)
    // Pas dans le club d'un autre, et l'échec laisse le lien utilisable
    const accept = (clubId: string) =>
      call(CLUB, 'POST', '/invitations/accept', { token, handover: { dpaAccepted: true, clubId } })
    expect((await accept('club-demo')).status).toBe(403)
    expect((await accept(real.id)).body.id).toBe(real.id)

    expect(await prisma.club.count({ where: { id: source.id } })).toBe(0)
    const moved = await prisma.tournament.findUniqueOrThrow({
      where: { id: t.id },
      include: { courts: true, invitations: true },
    })
    expect(moved.clubId).toBe(real.id)
    expect(moved.courts.map((c) => c.id)).toContain(court.id)
    expect(moved.courtClosures).toMatchObject([{ courtId: court.id }])
    expect(moved.invitations).toHaveLength(1)
    const courts = await prisma.court.findMany({
      where: { clubId: real.id },
      orderBy: { position: 'asc' },
    })
    // « Central » n'a servi qu'à un tournoi passé : gardée pour l'historique, fermée
    expect(courts.map((c) => [c.name, c.active])).toEqual([
      ['PISTE 1', true],
      ['Central', false],
    ])
    const players = await prisma.player.findMany({
      where: { clubId: real.id },
      include: { teamMembers: true },
      orderBy: { licence: 'asc' },
    })
    expect(players.map((x) => x.licence)).toEqual(['8700020', '8700021'])
    expect(players[0]).toMatchObject({ id: known.id, hideName: true })
    expect(players[0]?.teamMembers).toHaveLength(1)
    expect((await call(JA, 'GET', `/tournaments/${t.id}`)).status).toBe(200)
  })
})
