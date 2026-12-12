import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { TOURNAMENT_CODE_ALPHABET } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'
import { TrashService } from './trash.service'

process.env.DEV_AUTH_HEADER = 'true'

describe.skipIf(!hasDatabase)('Corbeille des tournois (base du seed)', () => {
  let app: INestApplication
  let base = ''
  const created: string[] = []
  const prisma = testPrisma()

  const call = async (path: string, user: string | null, method = 'GET', body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(user && { 'x-dev-user-id': user }) },
    })
    // biome-ignore lint/suspicious/noExplicitAny: réponses JSON de l'API
    const json: any = res.status === 204 ? null : await res.json()
    return { status: res.status, body: json }
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
  })

  afterAll(async () => {
    await prisma.tournament.deleteMany({ where: { id: { in: created } } })
    await prisma.$disconnect()
    await app?.close()
  })

  const newTournament = async (open: boolean) => {
    const res = await call('/clubs/club-demo/tournaments', 'jap-demo', 'POST', {
      name: 'Corbeille test',
      startsOn: '2027-03-06',
      endsOn: '2027-03-06',
      courtIds: [],
      dayStartsAt: '09:00',
      dayEndsAt: '20:00',
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 8 }],
    })
    expect(res.status).toBe(201)
    const t = res.body as { id: string; code: string }
    created.push(t.id)
    await prisma.tournamentReferee.create({
      data: { tournamentId: t.id, userId: 'adjoint-demo', role: 'ASSISTANT' },
    })
    if (open)
      expect(
        (
          await call(`/tournaments/${t.id}/status`, 'jap-demo', 'POST', {
            status: 'REGISTRATION_OPEN',
          })
        ).status,
      ).toBe(201)
    return t
  }

  it('suppression, page « annulé », lecture seule, demande de l’adjoint puis restauration', async () => {
    const t = await newTournament(true)
    expect((await call(`/public/tournaments/${t.code}/state`, null)).body).toEqual({
      state: 'OK',
      code: t.code,
    })

    expect(
      (await call(`/tournaments/${t.id}/trash`, 'adjoint-demo', 'POST', { reason: 'Travaux' }))
        .status,
    ).toBe(403)
    const del = await call(`/tournaments/${t.id}/trash`, 'jap-demo', 'POST', {
      reason: 'Travaux sur les pistes',
    })
    expect(del.status).toBe(201)
    // Nom du JAP tel qu'en base (renommable depuis « Mon compte »)
    const jap = await prisma.user.findUniqueOrThrow({ where: { id: 'jap-demo' } })
    expect(del.body).toMatchObject({ name: 'Corbeille test', deletedBy: jap.name })

    // Les routes du tournoi répondent 410 ; le JAP peut restaurer, l'adjoint non
    const asJap = await call(`/tournaments/${t.id}`, 'jap-demo')
    expect(asJap.status).toBe(410)
    expect(asJap.body).toMatchObject({
      code: 'TOURNAMENT_DELETED',
      details: { canRestore: true },
    })
    expect((await call(`/tournaments/${t.id}`, 'adjoint-demo')).body.details.canRestore).toBe(false)

    // Joueurs : plus rien du tournoi, seulement la page « annulé »
    expect((await call(`/public/tournaments/${t.code}`, null)).status).toBe(404)
    const state = await call(`/public/tournaments/${t.code}/state`, null)
    expect(state.body).toMatchObject({
      state: 'CANCELLED',
      name: 'Corbeille test',
      reason: 'Travaux sur les pistes',
      refunded: false,
    })

    const club = await call('/clubs/club-demo/tournaments', 'admin-demo')
    expect(club.body.some((x: { id: string }) => x.id === t.id)).toBe(false)
    const trash = await call('/clubs/club-demo/trash', 'admin-demo')
    expect(trash.body.find((x: { id: string }) => x.id === t.id)).toMatchObject({
      status: 'REGISTRATION_OPEN',
    })

    const seen = await call(`/tournaments/${t.id}/deleted`, 'adjoint-demo')
    expect(seen.body).toMatchObject({ canRestore: false, teams: [], log: [] })
    const ask = await call(`/tournaments/${t.id}/restore-request`, 'adjoint-demo', 'POST', {
      message: 'Les travaux sont décalés',
    })
    expect(ask.body).toEqual({ sentTo: 1 })
    expect((await call(`/tournaments/${t.id}/restore`, 'adjoint-demo', 'POST')).status).toBe(403)

    const admin = await call(`/tournaments/${t.id}/deleted`, 'admin-demo')
    expect(admin.body.canRestore).toBe(true)
    expect(admin.body.log.map((l: { action: string }) => l.action)).toContain('tournament.deleted')

    expect((await call(`/tournaments/${t.id}/restore`, 'admin-demo', 'POST')).status).toBe(201)
    expect((await call(`/tournaments/${t.id}`, 'jap-demo')).status).toBe(200)
    expect((await call(`/public/tournaments/${t.code}/state`, null)).body.state).toBe('OK')
  })

  it('code mal tapé : tournoi voisin proposé ; brouillon supprimé : introuvable', async () => {
    const t = await newTournament(true)
    const last = t.code.at(-1) ?? ''
    const typo = `${t.code.slice(0, -1)}${TOURNAMENT_CODE_ALPHABET.split('').find((c) => c !== last)}`
    const near = await call(`/public/tournaments/${typo.toLowerCase()}/state`, null)
    if (!(await prisma.tournament.count({ where: { code: typo } })))
      expect(near.body).toMatchObject({ state: 'NOT_FOUND', suggestion: { code: t.code } })

    const draft = await newTournament(false)
    await call(`/tournaments/${draft.id}/trash`, 'jap-demo', 'POST', { reason: 'Doublon' })
    expect((await call(`/public/tournaments/${draft.code}/state`, null)).body).toMatchObject({
      state: 'NOT_FOUND',
    })
  })

  it('effacement définitif, à la demande ou après 30 jours', async () => {
    const a = await newTournament(false)
    const b = await newTournament(false)
    for (const t of [a, b])
      await call(`/tournaments/${t.id}/trash`, 'jap-demo', 'POST', { reason: 'Test' })
    expect((await call(`/tournaments/${a.id}/erase`, 'jap-demo', 'DELETE')).status).toBe(204)
    expect(await prisma.tournament.count({ where: { id: a.id } })).toBe(0)

    await prisma.tournament.update({
      where: { id: b.id },
      data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) },
    })
    expect(await app.get(TrashService).purgeExpired()).toBeGreaterThanOrEqual(1)
    expect(await prisma.tournament.count({ where: { id: b.id } })).toBe(0)
  })
})
