import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { z } from 'zod'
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

export const TENUP_JOB = 'tenup.crawl'
/** Requêtes par passage nocturne : 600 × 5 s ≈ 50 min ; les clubs les moins récemment lus d'abord. */
export const REQUEST_BUDGET = 600

/** Seules données gardées d'une fiche (aucune donnée de joueur ni de juge-arbitre). */
export const tenupTournamentSchema = z
  .object({
    name: z.string().min(1).max(200),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    club: z.string().max(200),
    city: z.string().max(120),
    events: z.array(
      z.object({
        category: z.string().regex(/^P\d+$/),
        gender: z.enum(['MEN', 'WOMEN', 'MIXED']),
      }),
    ),
    registrationClosesAt: z.iso.date().nullable(),
  })
  .strict()
export type TenupTournament = z.infer<typeof tenupTournamentSchema>

/**
 * Extraction d'une fiche tournoi.
 * ponytail: en attente de fiches réelles enregistrées (fixtures) ; tant qu'elle renvoie null, aucune fiche n'est écrite.
 */
export function parseTournament(_html: string): TenupTournament | null {
  return null
}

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
