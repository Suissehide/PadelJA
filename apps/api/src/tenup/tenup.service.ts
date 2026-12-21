import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common'
import { type TenupFiche, type TenupTournament, tenupTournamentSchema } from '@padelja/shared'
import { loadEnv } from '../config/env'
import { JobsService } from '../jobs/jobs.service'
import { PrismaService } from '../prisma/prisma.service'
import { type PageCache, TenupClient } from './client'
import {
  CLUBS_SITEMAP,
  clubCode,
  clubTournamentsUrl,
  sitemapUrls,
  TENUP_ORIGIN,
  tournamentId,
  tournamentLinks,
} from './discovery'
import { parseTournament } from './fiche'

export const TENUP_JOB = 'tenup.crawl'
/** Requêtes par passage nocturne : 600 × 5 s ≈ 50 min ; les clubs les moins récemment lus d'abord. */
export const REQUEST_BUDGET = 600

// Schéma de la fiche partagé avec l'app (départ « Coller le lien Ten'Up », PJA-85)
// Lecture d'une fiche : fiche.ts (relevée sur des fiches réelles le 20/12/2026)
export { parseTournament, type TenupTournament, tenupTournamentSchema }

/**
 * Adresse d'une fiche tournoi Ten'Up, normalisée (sans paramètres ni page d'inscription) ; sinon 400.
 */
export function ficheUrl(raw: string) {
  let u: URL
  try {
    u = new URL(raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`)
  } catch {
    throw invalidLink()
  }
  const id = /^\/tournoi\/([^/]+)/.exec(u.pathname)?.[1]
  if (u.origin !== TENUP_ORIGIN || !id || u.pathname.includes('/inscription')) throw invalidLink()
  return `${TENUP_ORIGIN}/tournoi/${id}`
}
const invalidLink = () =>
  new BadRequestException({
    code: 'TENUP_LINK',
    message: 'Colle l’adresse de la fiche du tournoi (tenup.fft.fr/tournoi/…)',
  })

/** Connecteur Ten'Up public (PJA-84) : passage nocturne, désactivé tant que TENUP_CONNECTOR_ENABLED ≠ true. */
@Injectable()
export class TenupService implements OnModuleInit {
  private readonly logger = new Logger(TenupService.name)
  enabled = loadEnv().TENUP_CONNECTOR_ENABLED

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit() {
    await this.jobs.handle(TENUP_JOB, () => this.crawl().then(() => undefined), {
      cron: '0 3 * * *',
    })
  }

  readonly cache: PageCache = {
    get: (url) => this.prisma.tenupPage.findUnique({ where: { url } }),
    set: async (p) => {
      const data = { ...p, fetchedAt: new Date() }
      await this.prisma.tenupPage.upsert({ where: { url: p.url }, update: data, create: data })
    },
  }

  /** Client des lectures à la demande : un seul, pour garder le débit (5 s) entre deux JA. */
  private live: { client: TenupClient; robotsAt: number } | null = null

  /**
   * Fiche collée par le JA (PJA-85) : une seule page, à sa demande, jamais de page de recherche
   * (périmètre PJA-82). Relue au plus une fois par jour ; robots.txt relu chaque jour.
   */
  async lookup(raw: string, http: typeof fetch = fetch): Promise<TenupFiche> {
    if (!this.enabled)
      throw new NotFoundException({
        code: 'TENUP_DISABLED',
        message: 'Connecteur Ten’Up désactivé',
      })
    const url = ficheUrl(raw)
    const externalId = tournamentId(url)
    const known = await this.prisma.externalTournament.findUnique({
      where: { source_externalId: { source: 'TENUP', externalId } },
    })
    const day = 24 * 3600 * 1000
    if (known && Date.now() - known.fetchedAt.getTime() < day) {
      const cached = tenupTournamentSchema.safeParse(known.data)
      if (cached.success) return { ...cached.data, sourceUrl: url }
    }
    if (!this.live || Date.now() - this.live.robotsAt > day) {
      const client = new TenupClient(this.cache, http)
      await client.loadRobots(TENUP_ORIGIN)
      this.live = { client, robotsAt: Date.now() }
    }
    const { client } = this.live
    if (!client.allowed(url))
      throw new UnprocessableEntityException({
        code: 'TENUP_FORBIDDEN',
        message: 'Cette page Ten’Up ne peut pas être lue',
      })
    const page = await client.get(url).catch(() => null)
    const parsed = page?.body ? tenupTournamentSchema.safeParse(parseTournament(page.body)) : null
    if (!parsed?.success) {
      // Page inchangée depuis la dernière lecture : la fiche déjà enregistrée reste valable
      const cached = known && tenupTournamentSchema.safeParse(known.data)
      if (page && !page.body && cached?.success) return { ...cached.data, sourceUrl: url }
      throw new UnprocessableEntityException({
        code: 'TENUP_UNREADABLE',
        message: 'Fiche Ten’Up illisible : continue avec « Nouveau »',
      })
    }
    const row = {
      data: parsed.data,
      sourceUrl: url,
      hash: (await this.cache.get(url))?.hash ?? '',
      fetchedAt: new Date(),
    }
    await this.prisma.externalTournament.upsert({
      where: { source_externalId: { source: 'TENUP', externalId } },
      update: row,
      create: { source: 'TENUP', externalId, ...row },
    })
    return { ...parsed.data, sourceUrl: url }
  }

  async crawl(http: typeof fetch = fetch, wait?: (ms: number) => Promise<unknown>) {
    if (!this.enabled) return { requests: 0, saved: 0 }
    const client = new TenupClient(this.cache, http, wait)
    await client.loadRobots(TENUP_ORIGIN)

    // Sitemap des clubs (ou index de sitemaps) : codes de club
    const codes = new Set<string>()
    const queue = [CLUBS_SITEMAP]
    while (queue.length && client.requests < REQUEST_BUDGET / 10) {
      const url = queue.shift() as string
      const page = await client.get(url)
      if (!page.body) continue
      for (const loc of sitemapUrls(page.body)) {
        if (loc.endsWith('.xml')) queue.push(loc)
        const code = clubCode(loc)
        if (code) codes.add(code)
      }
    }

    // Clubs les moins récemment lus d'abord, dans le budget du passage
    const urls = [...codes].map(clubTournamentsUrl).filter((u) => client.allowed(u))
    const seen = new Map(
      (
        await this.prisma.tenupPage.findMany({
          where: { url: { in: urls } },
          select: { url: true, fetchedAt: true },
        })
      ).map((p) => [p.url, p.fetchedAt.getTime()]),
    )
    urls.sort((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0))

    let saved = 0
    for (const clubUrl of urls) {
      if (client.requests >= REQUEST_BUDGET) break
      const club = await client.get(clubUrl)
      if (!club.body || !club.changed) continue
      for (const link of tournamentLinks(club.body)) {
        if (client.requests >= REQUEST_BUDGET || !client.allowed(link)) continue
        const fiche = await client.get(link)
        if (!fiche.body || !fiche.changed) continue
        const parsed = tenupTournamentSchema.safeParse(parseTournament(fiche.body))
        if (!parsed.success) continue
        const row = {
          data: parsed.data,
          sourceUrl: link,
          hash: (await this.cache.get(link))?.hash ?? '',
          fetchedAt: new Date(),
        }
        await this.prisma.externalTournament.upsert({
          where: { source_externalId: { source: 'TENUP', externalId: tournamentId(link) } },
          update: row,
          create: { source: 'TENUP', externalId: tournamentId(link), ...row },
        })
        saved++
      }
    }
    this.logger.log(`Ten'Up : ${client.requests} requêtes, ${saved} fiches enregistrées`)
    return { requests: client.requests, saved }
  }
}
