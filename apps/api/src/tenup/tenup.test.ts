import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { type CachedPage, MIN_INTERVAL_MS, TenupClient, USER_AGENT } from './client'
import { clubCode, sitemapUrls, tournamentId, tournamentLinks } from './discovery'
import { parseTournament } from './fiche'
import { isAllowed, parseRobots } from './robots'
import { ficheUrl, TenupService, tenupTournamentSchema } from './tenup.service'

// Extrait du robots.txt relevé le 10/12/2026 (PJA-82)
const ROBOTS = `User-Agent: *
Allow: /
Disallow: /recherche/*/resultats
Disallow: /recherche/joueurs
Disallow: /tournoi/*/inscription/
Disallow: /api/
Disallow: /profil/`

describe('robots.txt', () => {
  const r = parseRobots(ROBOTS)
  it('respecte les interdits relevés', () => {
    expect(isAllowed(r, '/recherche/tournois/resultats?page=2')).toBe(false)
    expect(isAllowed(r, '/api/v1/tournois')).toBe(false)
    expect(isAllowed(r, '/tournoi/82190123/inscription/')).toBe(false)
    expect(isAllowed(r, '/profil/123')).toBe(false)
  })
  it('laisse les fiches, les pages de club et les sitemaps', () => {
    expect(isAllowed(r, '/tournoi/82190123')).toBe(true)
    expect(isAllowed(r, '/club/57330123/competitions/tournois')).toBe(true)
    expect(isAllowed(r, '/clubs-sitemap/sitemap.xml')).toBe(true)
  })
  it('un groupe à notre nom remplace le groupe « * »', () => {
    const own = parseRobots(`${ROBOTS}\n\nUser-agent: PadelJA-Bot\nDisallow: /`)
    expect(isAllowed(own, '/tournoi/1')).toBe(false)
  })
})

describe('découverte', () => {
  it('lit le sitemap et les codes de club', () => {
    const urls = sitemapUrls(
      '<urlset><url><loc>https://tenup.fft.fr/club/57330123</loc></url><url><loc> https://tenup.fft.fr/club/62000001/infos </loc></url></urlset>',
    )
    expect(urls.map(clubCode)).toEqual(['57330123', '62000001'])
  })
  it('garde les fiches, sans doublon ni inscription ni lien externe', () => {
    const html = `<a href="/tournoi/82190123">A</a><a href="/tournoi/82190123/">A</a>
      <a href="https://tenup.fft.fr/tournoi/82190124?x=1">B</a><a href="/tournoi/82190125/inscription/">I</a>
      <a href="https://example.com/tournoi/1">X</a><a href="/club/1">C</a>`
    expect(tournamentLinks(html)).toEqual([
      'https://tenup.fft.fr/tournoi/82190123',
      'https://tenup.fft.fr/tournoi/82190124',
    ])
    expect(tournamentId('https://tenup.fft.fr/tournoi/82190123')).toBe('82190123')
  })
})

describe('client', () => {
  const memory = () => {
    const pages = new Map<string, CachedPage>()
    return {
      get: async (u: string) => pages.get(u) ?? null,
      set: async (p: CachedPage) => void pages.set(p.url, p),
    }
  }
  it('user-agent identifié, 5 s entre deux requêtes, 304 = inchangé, interdits refusés', async () => {
    let clock = 0
    const waits: number[] = []
    const calls: { url: string; headers: Record<string, string> }[] = []
    const http = (async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, headers: init.headers })
      if (url.endsWith('/robots.txt')) return new Response(ROBOTS)
      if (init.headers['if-none-match'] === '"v1"') return new Response(null, { status: 304 })
      return new Response('<html>fiche</html>', { headers: { etag: '"v1"' } })
    }) as unknown as typeof fetch
    const client = new TenupClient(
      memory(),
      http,
      async (ms) => {
        waits.push(ms)
        clock += ms
      },
      () => clock,
    )
    await client.loadRobots('https://tenup.fft.fr')
    const first = await client.get('https://tenup.fft.fr/tournoi/1')
    const again = await client.get('https://tenup.fft.fr/tournoi/1')
    expect(first.changed).toBe(true)
    expect(again).toEqual({ url: 'https://tenup.fft.fr/tournoi/1', body: null, changed: false })
    expect(waits).toEqual([MIN_INTERVAL_MS, MIN_INTERVAL_MS])
    expect(calls.every((c) => c.headers['user-agent'] === USER_AGENT)).toBe(true)
    await expect(client.get('https://tenup.fft.fr/api/x')).rejects.toThrow('robots.txt')
    expect(calls).toHaveLength(3)
  })
  it('sans robots.txt lisible, rien n’est permis', async () => {
    const http = (async () => new Response('', { status: 503 })) as unknown as typeof fetch
    const client = new TenupClient(memory(), http, async () => {})
    await client.loadRobots('https://tenup.fft.fr')
    expect(client.allowed('https://tenup.fft.fr/tournoi/1')).toBe(false)
  })
})

describe('interrupteur', () => {
  it('désactivé : aucune requête vers Ten’Up', async () => {
    let calls = 0
    const service = new TenupService({} as never, {} as never, {} as never)
    service.enabled = false
    const http = (async () => {
      calls++
      return new Response('')
    }) as unknown as typeof fetch
    expect(await service.crawl(http)).toMatchObject({ requests: 0, saved: 0 })
    expect(calls).toBe(0)
  })
})

describe('fiche collée (PJA-85)', () => {
  it('normalise l’adresse de la fiche', () => {
    expect(ficheUrl('https://tenup.fft.fr/tournoi/82431907?utm=x')).toBe(
      'https://tenup.fft.fr/tournoi/82431907',
    )
    expect(ficheUrl(' tenup.fft.fr/tournoi/82431907/ ')).toBe(
      'https://tenup.fft.fr/tournoi/82431907',
    )
  })
  it('refuse les autres pages et les autres sites', () => {
    for (const bad of [
      'https://tenup.fft.fr/tournoi/82431907/inscription/',
      'https://tenup.fft.fr/recherche/tournois/resultats',
      'https://example.com/tournoi/1',
      'pas une adresse',
    ])
      expect(() => ficheUrl(bad)).toThrow()
  })
  it('connecteur coupé : aucune lecture', async () => {
    const service = new TenupService({} as never, {} as never, {} as never)
    service.enabled = false
    const http = vi.fn()
    await expect(service.lookup('https://tenup.fft.fr/tournoi/1', http)).rejects.toThrow(
      /désactivé/,
    )
    expect(http).not.toHaveBeenCalled()
  })
})

describe('lecture d’une fiche (structure relevée le 20/12/2026)', () => {
  const html = readFileSync(join(__dirname, 'fixtures/fiche-padel.html.txt'), 'utf8')
  it('lit nom, dates, club, ville et épreuves, sans donnée personnelle', () => {
    const fiche = parseTournament(html)
    expect(fiche).toEqual({
      name: 'P50F & P25H Club de test',
      startsOn: '2027-01-30',
      endsOn: '2027-01-30',
      club: 'CLUB DE TEST PADEL',
      city: 'BORDEAUX',
      events: [
        { category: 'P50', gender: 'WOMEN', maxTeams: 16, priceCents: 2500 },
        { category: 'P25', gender: 'MEN', maxTeams: null, priceCents: 2500 },
      ],
      registrationClosesAt: '2027-01-27',
    })
    expect(tenupTournamentSchema.safeParse(fiche).success).toBe(true)
    expect(JSON.stringify(fiche)).not.toContain('retiré')
  })
  it('page sans données de tournoi, ou tennis : rien', () => {
    expect(parseTournament('<html><body>Maintenance</body></html>')).toBeNull()
    expect(parseTournament(html.replace('\\"PADEL\\"', '\\"TENNIS\\"'))).toBeNull()
  })
})
