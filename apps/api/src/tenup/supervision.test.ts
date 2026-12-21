import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFiche } from './fiche'
import { RunHealth } from './health'
import { TenupService } from './tenup.service'

const sentry = vi.hoisted(() => ({ captureMessage: vi.fn() }))
vi.mock('@sentry/nestjs', () => sentry)

const ORIGIN = 'https://tenup.fft.fr'
const FICHE = readFileSync(join(__dirname, 'fixtures/fiche-padel.html.txt'), 'utf8')
/** Même fiche après un changement de structure de Ten'Up : la clé des épreuves a été renommée. */
const BROKEN = FICHE.replaceAll('\\"epreuves\\":', '\\"listeEpreuves\\":')
const TENNIS = FICHE.replace('\\"PADEL\\"', '\\"TENNIS\\"')

/** Base en mémoire : seulement ce que le connecteur utilise. */
function fakePrisma() {
  const db = {
    pages: new Map<string, Record<string, unknown>>(),
    tournaments: new Map<string, unknown>(),
    // biome-ignore lint/suspicious/noExplicitAny: état libre, lu champ par champ
    state: null as any,
    audit: [] as { action: string; actorId: string }[],
  }
  const prisma = {
    tenupPage: {
      findUnique: async ({ where }: { where: { url: string } }) => db.pages.get(where.url) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { url: string }
        create: Record<string, unknown>
      }) => void db.pages.set(where.url, create),
      findMany: async () => [],
    },
    externalTournament: {
      findUnique: async () => null,
      upsert: async ({ create }: { create: { externalId: string } }) =>
        void db.tournaments.set(create.externalId, create),
    },
    connectorState: {
      findUnique: async () => db.state,
      upsert: async ({ create, update }: { create: object; update: object }) => {
        db.state = db.state ? { ...db.state, ...update } : { ...create }
      },
      update: async ({ data }: { data: object }) => {
        db.state = { ...db.state, ...data }
      },
    },
    user: { findMany: async () => [{ email: 'equipe@padelja.test' }] },
    auditLog: {
      create: async ({ data }: { data: { action: string; actorId: string } }) =>
        void db.audit.push(data),
    },
  }
  return { db, prisma }
}

/** Ten'Up simulé : un club et `n` fiches, toutes rendues par `fiche(i)`. */
function fakeTenup(n: number, fiche: (i: number) => string) {
  const calls: string[] = []
  const http = (async (url: string) => {
    calls.push(url)
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /api/')
    if (url.endsWith('sitemap.xml'))
      return new Response(`<urlset><url><loc>${ORIGIN}/club/57330123</loc></url></urlset>`)
    if (url.includes('/club/'))
      return new Response(
        Array.from({ length: n }, (_, i) => `<a href="/tournoi/${1000 + i}">T</a>`).join(''),
      )
    const i = Number(/tournoi\/(\d+)/.exec(url)?.[1]) - 1000
    return new Response(fiche(i))
  }) as unknown as typeof fetch
  return { http, calls }
}

function service() {
  const { db, prisma } = fakePrisma()
  const mail = { send: vi.fn(async () => {}) }
  const s = new TenupService(prisma as never, {} as never, mail as never)
  s.enabled = true
  return { s, db, mail }
}
const noWait = async () => {}

beforeEach(() => sentry.captureMessage.mockClear())

describe('lecture d’une fiche : échec ou autre sport', () => {
  it('distingue une page cassée d’un tournoi de tennis', () => {
    expect('fiche' in readFiche(FICHE)).toBe(true)
    expect(readFiche(TENNIS)).toEqual({ otherSport: true })
    expect(readFiche(BROKEN)).toEqual({ error: 'données du tournoi introuvables' })
  })
})

describe('seuil d’échec', () => {
  it('quelques échecs isolés ne coupent pas, plus de 20 % dès 5 fiches coupent', () => {
    const h = new RunHealth()
    h.fail('a', 'x')
    expect(h.tripped).toBe(false)
    for (let i = 0; i < 4; i++) h.ok()
    expect(h.rate).toBe(0.2)
    expect(h.tripped).toBe(false)
    h.fail('b', 'x')
    expect(h.tripped).toBe(true)
  })
})

describe('supervision du connecteur (PJA-86)', () => {
  it('page HTML modifiée : coupure automatique, rien d’écrit, alerte Sentry et e-mail', async () => {
    const { s, db, mail } = service()
    const site = fakeTenup(20, () => BROKEN)
    const run = await s.crawl(site.http, noWait)

    expect(run).toMatchObject({ checked: 5, failed: 5, saved: 0, cut: true })
    // Arrêt net : les 15 autres fiches ne sont pas demandées
    expect(site.calls.filter((u) => u.includes('/tournoi/'))).toHaveLength(5)
    expect(db.tournaments.size).toBe(0)
    expect(db.state).toMatchObject({ cutReason: 'AUTO', cutBy: 'system', lastFailed: 5 })
    expect(db.audit).toContainEqual(expect.objectContaining({ action: 'tenup.cut' }))

    expect(sentry.captureMessage).toHaveBeenCalledTimes(1)
    const [message, ctx] = sentry.captureMessage.mock.calls[0] as [string, { extra: object }]
    expect(message).toMatch(/coupé automatiquement : 100 %/)
    expect(ctx.extra).toMatchObject({
      failures: expect.arrayContaining([
        { url: `${ORIGIN}/tournoi/1000`, reason: 'données du tournoi introuvables' },
      ]),
    })
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'equipe@padelja.test', subject: message }),
    )

    // Coupé : le départ Ten'Up disparaît de l'app et plus aucune requête
    expect(await s.isActive()).toBe(false)
    const again = fakeTenup(20, () => FICHE)
    expect(await s.crawl(again.http, noWait)).toMatchObject({ requests: 0 })
    expect(again.calls).toHaveLength(0)
    await expect(s.lookup(`${ORIGIN}/tournoi/1000`, again.http)).rejects.toThrow(/désactivé/)
  })

  it('fiches valides et tournois de tennis : pas de coupure, bilan enregistré', async () => {
    const { s, db } = service()
    const site = fakeTenup(10, (i) => (i % 2 ? TENNIS : FICHE))
    const run = await s.crawl(site.http, noWait)
    expect(run).toMatchObject({ checked: 5, failed: 0, saved: 5, cut: false })
    expect(db.state.cutAt).toBeUndefined()
    expect(sentry.captureMessage).not.toHaveBeenCalled()
    const state = await s.connector()
    expect(state).toMatchObject({
      configured: true,
      active: true,
      cut: null,
      lastRun: { checked: 5, failed: 0, saved: 5, failureRate: 0 },
    })
  })

  it('un échec sur dix reste sous le seuil : la fiche invalide n’est pas écrite', async () => {
    const { s, db } = service()
    const site = fakeTenup(10, (i) => (i === 3 ? BROKEN : FICHE))
    expect(await s.crawl(site.http, noWait)).toMatchObject({ failed: 1, saved: 9, cut: false })
    expect(db.tournaments.has('1003')).toBe(false)
    expect((await s.connector()).failures).toEqual([
      { url: `${ORIGIN}/tournoi/1003`, reason: 'données du tournoi introuvables' },
    ])
  })

  it('Ten’Up nous bloque (403) : compté en échec, coupure', async () => {
    const { s } = service()
    const site = fakeTenup(10, () => FICHE)
    const http = (async (url: string) =>
      url.includes('/tournoi/')
        ? new Response('', { status: 403 })
        : site.http(url)) as unknown as typeof fetch
    expect(await s.crawl(http, noWait)).toMatchObject({ failed: 5, cut: true })
  })

  it('file d’attente Cloudflare (200) : coupure immédiate, rien de mis en cache ni d’écrit', async () => {
    const { s, db } = service()
    const site = fakeTenup(10, () => FICHE)
    const queue =
      '<html><head><title>Waiting Room</title></head><body class="cf-waiting-room">…</body></html>'
    const http = (async (url: string) =>
      url.includes('/tournoi/1002')
        ? new Response(queue, { headers: { server: 'cloudflare' } })
        : site.http(url)) as unknown as typeof fetch
    const run = await s.crawl(http, noWait)
    expect(run).toMatchObject({ saved: 2, cut: true })
    expect(site.calls.filter((u) => u.includes('/tournoi/'))).toHaveLength(2)
    expect(db.pages.has(`${ORIGIN}/tournoi/1002`)).toBe(false)
    expect(db.state).toMatchObject({ cutReason: 'AUTO' })
    expect(db.state.lastFailures).toEqual([
      { url: `${ORIGIN}/tournoi/1002`, reason: expect.stringMatching(/Cloudflare/) },
    ])
    expect(sentry.captureMessage.mock.calls[0]?.[0]).toMatch(/Cloudflare/)
  })

  it('défi Cloudflare dès le robots.txt : coupure, aucune autre requête', async () => {
    const { s } = service()
    const calls: string[] = []
    const http = (async (url: string) => {
      calls.push(url)
      return new Response('', { status: 403, headers: { 'cf-mitigated': 'challenge' } })
    }) as unknown as typeof fetch
    expect(await s.crawl(http, noWait)).toMatchObject({ requests: 1, cut: true })
    expect(calls).toEqual([`${ORIGIN}/robots.txt`])
  })

  it('fiche collée bloquée par Cloudflare : message clair, connecteur pas coupé', async () => {
    const { s } = service()
    const http = (async () =>
      new Response('', {
        status: 503,
        headers: { server: 'cloudflare' },
      })) as unknown as typeof fetch
    await expect(s.lookup(`${ORIGIN}/tournoi/1000`, http)).rejects.toMatchObject({
      response: { code: 'TENUP_BLOCKED' },
    })
    expect(await s.isActive()).toBe(true)
  })

  it('sitemap sans aucun club : coupure sans lire de fiche', async () => {
    const { s, db } = service()
    const http = (async (url: string) =>
      new Response(
        url.endsWith('/robots.txt') ? 'User-agent: *\nAllow: /' : '<html>nouveau site</html>',
      )) as unknown as typeof fetch
    expect(await s.crawl(http, noWait)).toMatchObject({ requests: 2, cut: true })
    expect(db.state.lastFailures).toEqual([
      { url: `${ORIGIN}/clubs-sitemap/sitemap.xml`, reason: 'sitemap des clubs sans aucun club' },
    ])
  })

  it('coupure manuelle journalisée, effective au passage suivant, puis remise en marche', async () => {
    const { s, db } = service()
    const cut = await s.setActive('admin', false)
    expect(cut).toMatchObject({ active: false, cut: { reason: 'MANUAL', by: 'admin' } })
    const site = fakeTenup(5, () => FICHE)
    expect(await s.crawl(site.http, noWait)).toMatchObject({ requests: 0 })
    expect(site.calls).toHaveLength(0)

    expect(await s.setActive('admin', true)).toMatchObject({ active: true, cut: null })
    expect(await s.crawl(site.http, noWait)).toMatchObject({ saved: 5 })
    expect(db.audit.map((a) => a.action)).toEqual(['tenup.cut', 'tenup.resume'])
  })

  it('non configuré : jamais actif, même sans coupure', async () => {
    const { s } = service()
    s.enabled = false
    expect(await s.connector()).toMatchObject({ configured: false, active: false })
  })
})
