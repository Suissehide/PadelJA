import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  TENUP_FAILURE_THRESHOLD,
  type TenupConnector,
  type TenupFiche,
  type TenupTournament,
  tenupTournamentSchema,
} from '@padelja/shared'
import * as Sentry from '@sentry/nestjs'
import { loadEnv } from '../config/env'
import type { Prisma } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'
import { BlockedError, type PageCache, TenupClient } from './client'
import {
  CLUBS_SITEMAP,
  clubCode,
  clubTournamentsUrl,
  sitemapUrls,
  TENUP_ORIGIN,
  tournamentId,
  tournamentLinks,
} from './discovery'
import { parseTournament, readFiche } from './fiche'
import { RunHealth } from './health'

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

const SOURCE = 'TENUP' as const

/**
 * Connecteur Ten'Up public (PJA-84) : passage nocturne, désactivé tant que TENUP_CONNECTOR_ENABLED ≠ true.
 * Supervision (PJA-86) : coupure automatique au-delà de 20 % de fiches en échec, alerte Sentry et
 * e-mail à l'équipe, coupure manuelle depuis le back-office plateforme.
 */
@Injectable()
export class TenupService implements OnModuleInit {
  private readonly logger = new Logger(TenupService.name)
  /** TENUP_CONNECTOR_ENABLED : le connecteur est configuré (il peut être coupé, voir `isActive`). */
  enabled = loadEnv().TENUP_CONNECTOR_ENABLED

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly mail: MailService,
  ) {}

  private state() {
    return this.prisma.connectorState.findUnique({ where: { source: SOURCE } })
  }

  /** Configuré et pas coupé (automatiquement ou depuis le back-office). Sans configuration, aucune lecture en base. */
  async isActive() {
    if (!this.enabled) return false
    return !(await this.state())?.cutAt
  }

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
    if (!(await this.isActive()))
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
    let page: Awaited<ReturnType<TenupClient['get']>> | null
    try {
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
      page = await client.get(url).catch((error) => {
        if (error instanceof BlockedError) throw error
        return null
      })
    } catch (error) {
      if (!(error instanceof BlockedError)) throw error
      // robots.txt relu à la prochaine demande ; Cloudflare n'est jamais contourné
      this.live = null
      this.logger.warn(`Ten'Up : ${error.message} (${error.url})`)
      throw new ServiceUnavailableException({
        code: 'TENUP_BLOCKED',
        message: 'Ten’Up refuse la lecture automatique en ce moment : continue avec « Nouveau »',
      })
    }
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

  /**
   * Passage nocturne. Chaque fiche nouvelle ou modifiée est lue et validée (Zod) avant écriture ;
   * au-delà du seuil d'échec, le passage s'arrête net, le connecteur se coupe et l'équipe est alertée.
   * Une coupure manuelle faite pendant le passage l'arrête au club suivant.
   */
  async crawl(http: typeof fetch = fetch, wait?: (ms: number) => Promise<unknown>) {
    if (!(await this.isActive()))
      return { requests: 0, checked: 0, failed: 0, saved: 0, cut: false }
    const startedAt = new Date()
    await this.prisma.connectorState.upsert({
      where: { source: SOURCE },
      update: { lastRunAt: startedAt, lastRunEndedAt: null },
      create: { source: SOURCE, lastRunAt: startedAt },
    })
    const client = new TenupClient(this.cache, http, wait)
    const health = new RunHealth()
    const out = { saved: 0 }
    try {
      await this.pass(client, health, out)
    } catch (error) {
      // Bloqués par Cloudflare : on arrête là et on coupe, sans jamais chercher à contourner
      if (!(error instanceof BlockedError)) throw error
      health.break(error.url, error.message)
    } finally {
      await this.endRun(client, health, out.saved)
    }
    const { saved } = out
    this.logger.log(
      `Ten'Up : ${client.requests} requêtes, ${health.checked} fiches lues, ${health.failed} en échec, ${saved} enregistrées`,
    )
    return {
      requests: client.requests,
      checked: health.checked,
      failed: health.failed,
      saved,
      cut: health.tripped,
    }
  }

  /** Lecture des sitemaps, des pages de club et des fiches ; `out.saved` compte les fiches écrites. */
  private async pass(client: TenupClient, health: RunHealth, out: { saved: number }) {
    await client.loadRobots(TENUP_ORIGIN)

    // Sitemap des clubs (ou index de sitemaps) : codes de club
    const codes = new Set<string>()
    const queue = [CLUBS_SITEMAP]
    let read = false
    let unchanged = false
    while (queue.length && client.requests < REQUEST_BUDGET / 10) {
      const url = queue.shift() as string
      const page = await client.get(url)
      if (!page.body) {
        unchanged = true
        continue
      }
      read = true
      for (const loc of sitemapUrls(page.body)) {
        if (loc.endsWith('.xml')) queue.push(loc)
        const code = clubCode(loc)
        if (code) codes.add(code)
      }
    }
    // Sitemap lu mais sans aucun club : sa structure a changé
    if (read && !codes.size) {
      health.break(CLUBS_SITEMAP, 'sitemap des clubs sans aucun club')
      return
    }
    // Sitemap inchangé (304) : les pages de club déjà connues
    const known = unchanged
      ? await this.prisma.tenupPage.findMany({
          where: { url: { startsWith: `${TENUP_ORIGIN}/club/` } },
          select: { url: true },
        })
      : []
    for (const { url } of known) {
      const code = clubCode(url)
      if (code) codes.add(code)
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

    for (const clubUrl of urls) {
      if (client.requests >= REQUEST_BUDGET) break
      // Coupure manuelle pendant le passage : on s'arrête là
      if ((await this.state())?.cutAt) break
      const club = await client.get(clubUrl)
      if (!club.body || !club.changed) continue
      for (const link of tournamentLinks(club.body)) {
        if (client.requests >= REQUEST_BUDGET || !client.allowed(link)) continue
        let fiche: Awaited<ReturnType<TenupClient['get']>>
        try {
          fiche = await client.get(link)
        } catch (error) {
          if (error instanceof BlockedError) throw error
          // Ten'Up refuse ou ne répond plus (panne, 404) : compté comme un échec
          health.fail(link, error instanceof Error ? error.message : String(error))
          if (health.tripped) return
          continue
        }
        if (!fiche.body || !fiche.changed) continue
        const read = readFiche(fiche.body)
        if ('otherSport' in read) continue
        if ('error' in read) {
          // Jamais d'écriture d'une fiche invalide
          health.fail(link, read.error)
          if (health.tripped) return
          continue
        }
        health.ok()
        const row = {
          data: read.fiche,
          sourceUrl: link,
          hash: (await this.cache.get(link))?.hash ?? '',
          fetchedAt: new Date(),
        }
        await this.prisma.externalTournament.upsert({
          where: { source_externalId: { source: SOURCE, externalId: tournamentId(link) } },
          update: row,
          create: { source: SOURCE, externalId: tournamentId(link), ...row },
        })
        out.saved++
      }
    }
  }

  /** Bilan du passage enregistré pour le back-office ; coupure et alerte si le seuil est dépassé. */
  private async endRun(client: TenupClient, health: RunHealth, saved: number) {
    const tripped = health.tripped
    const now = new Date()
    await this.prisma.connectorState.update({
      where: { source: SOURCE },
      data: {
        lastRunEndedAt: now,
        lastRequests: client.requests,
        lastChecked: health.checked,
        lastFailed: health.failed,
        lastSaved: saved,
        lastFailures: health.failures as Prisma.InputJsonValue,
        ...(tripped ? { cutAt: now, cutReason: 'AUTO', cutBy: 'system' } : {}),
      },
    })
    if (!tripped) return
    const why =
      health.broken ??
      `${Math.round(health.rate * 100)} % de fiches en échec (${health.failed} sur ${health.checked}, seuil ${TENUP_FAILURE_THRESHOLD * 100} %)`
    await this.prisma.auditLog.create({
      data: {
        actorId: 'system',
        action: 'tenup.cut',
        target: SOURCE,
        after: { reason: 'AUTO', why } as Prisma.InputJsonValue,
      },
    })
    await this.alert(why, health.failures)
  }

  /** Alerte immédiate : Sentry (événement d'erreur) et e-mail à l'équipe plateforme. */
  private async alert(why: string, failures: { url: string; reason: string }[]) {
    const subject = `Connecteur Ten'Up coupé automatiquement : ${why}`
    this.logger.error(subject)
    Sentry.captureMessage(subject, {
      level: 'error',
      tags: { connector: 'tenup', cut: 'auto' },
      fingerprint: ['tenup-connector-cut'],
      extra: { failures },
    })
    const sample = failures.map((f) => `- ${f.url} : ${f.reason}`).join('\n')
    const text = `Le connecteur Ten'Up s'est coupé : ${why}.

Aucune fiche invalide n'a été enregistrée. Les juges-arbitres ne voient plus le départ « Coller le lien Ten'Up » et gardent l'import MOJA.
Ten'Up a sans doute changé la structure de ses pages : corriger la lecture des fiches, puis le remettre en marche depuis le back-office plateforme.

Pages en échec (échantillon) :
${sample}`
    const admins = await this.prisma.user.findMany({
      where: { platformAdmin: true },
      select: { email: true },
    })
    for (const { email } of admins)
      await this.mail
        .send({ to: email, subject, text, html: `<pre>${escapeHtml(text)}</pre>` })
        .catch((error) => this.logger.error(`Alerte Ten'Up non envoyée à ${email}`, error))
  }

  /** État pour le back-office plateforme. */
  async connector(): Promise<TenupConnector> {
    const s = await this.state()
    return {
      configured: this.enabled,
      active: this.enabled && !s?.cutAt,
      cut: s?.cutAt
        ? {
            reason: s.cutReason === 'MANUAL' ? 'MANUAL' : 'AUTO',
            at: s.cutAt.toISOString(),
            by: s.cutBy,
          }
        : null,
      lastRun: s?.lastRunAt
        ? {
            startedAt: s.lastRunAt.toISOString(),
            endedAt: s.lastRunEndedAt?.toISOString() ?? null,
            requests: s.lastRequests,
            checked: s.lastChecked,
            failed: s.lastFailed,
            saved: s.lastSaved,
            failureRate: s.lastChecked ? s.lastFailed / s.lastChecked : 0,
          }
        : null,
      failures: Array.isArray(s?.lastFailures)
        ? (s.lastFailures as { url: string; reason: string }[])
        : [],
      threshold: TENUP_FAILURE_THRESHOLD,
    }
  }

  /** Coupure ou remise en marche manuelle, journalisée : effective dès la prochaine requête. */
  async setActive(actorId: string, active: boolean) {
    const before = await this.connector()
    const data = active
      ? { cutAt: null, cutReason: null, cutBy: null }
      : { cutAt: new Date(), cutReason: 'MANUAL', cutBy: actorId }
    if (active || !before.cut)
      await this.prisma.connectorState.upsert({
        where: { source: SOURCE },
        update: data,
        create: { source: SOURCE, ...data },
      })
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: active ? 'tenup.resume' : 'tenup.cut',
        target: SOURCE,
        before: { active: before.active, cut: before.cut } as Prisma.InputJsonValue,
        after: { active } as Prisma.InputJsonValue,
      },
    })
    return this.connector()
  }
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
