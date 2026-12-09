import { createHash } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { generateDraw } from '@padelja/fft-rules'
import { drawProofText } from '@padelja/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hasDatabase, testPrisma } from '../test/db'

process.env.DEV_AUTH_HEADER = 'true'

// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
type AnyBody = any
const CLUB = 'club-reveal-e2e'

/** Tirage en direct : révélation pas à pas, vue publique masquée, relance journalisée. */
describe.skipIf(!hasDatabase)('Tirage en direct (base du seed)', () => {
  const prisma = testPrisma()
  let app: INestApplication
  let base = ''
  let tournamentId = ''
  let eventId = ''
  let courtId = ''
  const req = async (
    path: string,
    method = 'GET',
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const res = await fetch(`${base}/tournaments/${tournamentId}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo', ...headers },
    })
    return { status: res.status, body: (await res.json()) as AnyBody }
  }
  const ev = (path: string, method = 'GET', body?: unknown) =>
    req(`/events/${eventId}${path}`, method, body)
  const cleanup = async () => {
    await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
    await prisma.team.deleteMany({ where: { members: { some: { player: { clubId: CLUB } } } } })
    await prisma.club.deleteMany({ where: { id: CLUB } })
  }

  beforeAll(async () => {
    const { AppModule } = await import('../app.module.js')
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.listen(0)
    base = await app.getUrl()
    await cleanup()
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Tirage e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    courtId = (await prisma.court.create({ data: { clubId: CLUB, name: 'P1', position: 1 } })).id
    const res = await fetch(`${base}/clubs/${CLUB}/tournaments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
      body: JSON.stringify({
        name: 'Test tirage direct',
        startsOn: '2027-02-13',
        endsOn: '2027-02-13',
        courtIds: [courtId],
        events: [{ category: 'P100', gender: 'MEN', matchFormat: 'B2', maxTeams: 16 }],
      }),
    })
    const t = (await res.json()) as { id: string; events: { id: string }[] }
    tournamentId = t.id
    eventId = t.events[0]?.id ?? ''
    for (let i = 0; i < 8; i++)
      await ev('/registrations', 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(7_900_000 + i * 2 + k),
          firstName: 'Test',
          lastName: `Tirage${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await ev('/registrations/seeding', 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    await ev('/draw', 'POST', { format: 'TDL', confirm: true })
    // Tournoi visible du public (inscriptions ouvertes), tableau encore modifiable
    await req('/status', 'POST', { status: 'REGISTRATION_OPEN' })
  })

  afterAll(async () => {
    await cleanup()
    await prisma.$disconnect()
    await app?.close()
  })

  it('révèle les paires dans l’ordre d’entrée sans changer le tableau, masque le reste en public, relance tracée', async () => {
    const before = (await ev('/draw')).body
    const teamsOf = (d: AnyBody) =>
      d.matches
        .filter((m: AnyBody) => m.round === 1)
        .flatMap((m: AnyBody) => [m.teamAId, m.teamBId])
    const started = await ev('/draw/reveal', 'POST', { action: 'start' })
    expect(started.status).toBe(201)
    expect(started.body.reveal).toMatchObject({ shown: 0, total: 8, pots: [2, 4, 8] })
    // Le JAP voit tout, la vue publique rien
    expect(teamsOf(started.body)).toEqual(teamsOf(before))
    const code = (await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })).code
    const pub = async () => {
      const res = await fetch(`${base}/public/tournaments/${code}/live`)
      const live = (await res.json()) as AnyBody
      return live.events[0].draw
    }
    expect(teamsOf(await pub()).filter(Boolean)).toHaveLength(0)

    const one = (await ev('/draw/reveal', 'POST', { action: 'next' })).body
    expect(one.reveal.shown).toBe(1)
    expect(one.reveal.teams[0].weight).not.toBeNull()
    expect(teamsOf(await pub()).filter(Boolean)).toEqual([one.reveal.teams[0].teamId])
    expect((await ev('/draw/reveal', 'POST', { action: 'pot' })).body.reveal.shown).toBe(2)
    expect((await ev('/draw/reveal', 'POST', { action: 'pot' })).body.reveal.shown).toBe(4)
    const all = (await ev('/draw/reveal', 'POST', { action: 'all' })).body
    expect(all.reveal.shown).toBe(8)
    expect(teamsOf(await pub())).toEqual(teamsOf(before))
    // Même tableau qu'un tirage non animé
    expect(all.seed).toBe(before.seed)

    const reseeded = await ev('/draw/reseed', 'POST')
    expect(reseeded.status).toBe(201)
    expect(reseeded.body.seed).not.toBe(before.seed)
    expect(reseeded.body.reveal.shown).toBe(0)
    const log = await prisma.tournamentLog.findFirstOrThrow({
      where: { tournamentId, action: 'draw.reseeded' },
    })
    expect(log.details).toMatchObject({ oldSeed: before.seed, seed: reseeded.body.seed })
    expect((await ev('/draw/reveal', 'POST', { action: 'stop' })).body.reveal).toBeNull()
  })

  it('partage en un geste : texte WhatsApp, lien public, image PNG (PJA-91)', async () => {
    const code = (await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })).code
    const draw = (await ev('/draw')).body
    const m = draw.matches.find((x: AnyBody) => x.status === 'READY')
    await req(`/matches/${m.id}/score`, 'PUT', {
      score: [
        { a: 2, b: 6 },
        { a: 3, b: 6 },
      ],
      version: m.version,
      operationId: crypto.randomUUID(),
    })
    const res = await fetch(`${base}/public/tournaments/${code}/share?kind=match&match=${m.id}`)
    expect(res.status).toBe(200)
    const share = (await res.json()) as AnyBody
    expect(share.text).toMatch(
      /^\*Test tirage direct · P100 .* · .*\*\n\n.* bat .* 6-2 6-3\n\nhttp.*\/t\//,
    )
    expect(share.url).toContain(`/t/${code}`)
    const draws = (await (
      await fetch(`${base}/public/tournaments/${code}/share?kind=draw&event=${eventId}`)
    ).json()) as AnyBody
    expect(draws.lines.some((l: string) => l.includes(' bat '))).toBe(true)
    const png = await fetch(`${base}${draws.imagePath}`)
    expect(png.headers.get('content-type')).toBe('image/png')
    expect((await png.arrayBuffer()).byteLength).toBeGreaterThan(5000)
    expect((await fetch(`${base}/public/tournaments/${code}/share?kind=nope`)).status).toBe(400)
  })

  it('tirage certifié : empreinte vérifiable, tirage rejoué identique, paire modifiée visible (PJA-114)', async () => {
    const code = (await prisma.tournament.findUniqueOrThrow({ where: { id: tournamentId } })).code
    const get = async () =>
      (await (
        await fetch(`${base}/public/tournaments/${code}/events/${eventId}/draw-proof`)
      ).json()) as AnyBody
    const proof = await get()
    expect(proof.pairs).toHaveLength(8)
    expect(proof.currentFingerprint).toBe(proof.fingerprint)
    const text = drawProofText(proof)
    expect(createHash('sha256').update(text).digest('hex')).toBe(proof.fingerprint)
    const ordered = [...proof.pairs]
      .sort((a: AnyBody, b: AnyBody) => a.seed - b.seed)
      .map((p: AnyBody) => p.teamId)
    expect(generateDraw(proof.format, ordered, proof.drawSeed).placement).toEqual(proof.placement)
    // Une paire modifiée après le tirage change l'empreinte
    const player = await prisma.player.findFirstOrThrow({
      where: { clubId: CLUB, lastName: 'TIRAGE00' },
    })
    await prisma.player.update({ where: { id: player.id }, data: { lastName: 'AUTRE' } })
    const after = await get()
    expect(after.fingerprint).toBe(proof.fingerprint)
    expect(after.currentFingerprint).not.toBe(proof.fingerprint)
  })
})
