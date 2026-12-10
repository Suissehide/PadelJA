import { createHash } from 'node:crypto'
import { BOT_NAME, isAllowed, parseRobots, type Robots } from './robots'

export const USER_AGENT = `${BOT_NAME}/1.0 (+https://padelja.qwetle.fr/robot; crawler@padelja.qwetle.fr)`
/** Une requête toutes les 5 s au plus (PJA-84). */
export const MIN_INTERVAL_MS = 5_000

export type CachedPage = {
  url: string
  etag: string | null
  lastModified: string | null
  hash: string
}
export type PageCache = {
  get(url: string): Promise<CachedPage | null>
  set(page: CachedPage): Promise<void>
}
/** Page lue : `changed` faux si le serveur répond 304 ou si le contenu a la même empreinte. */
export type Fetched = { url: string; body: string | null; changed: boolean }

/**
 * Client poli : robots.txt relu à chaque passage, débit limité, requêtes conditionnelles (ETag,
 * Last-Modified), user-agent identifié avec un contact.
 */
export class TenupClient {
  private robots: Robots | null = null
  private last: number | null = null
  requests = 0

  constructor(
    private readonly cache: PageCache,
    private readonly http: typeof fetch = fetch,
    private readonly wait = (ms: number) => new Promise((r) => setTimeout(r, ms)),
    private readonly now = () => Date.now(),
  ) {}

  private async throttle() {
    const delay = this.last === null ? 0 : this.last + MIN_INTERVAL_MS - this.now()
    if (delay > 0) await this.wait(delay)
    this.last = this.now()
    this.requests++
  }

  /** Relit le robots.txt (à appeler au début de chaque passage). */
  async loadRobots(origin: string) {
    await this.throttle()
    const res = await this.http(`${origin}/robots.txt`, { headers: { 'user-agent': USER_AGENT } })
    // Pas de robots.txt lisible : on s'abstient plutôt que de tout supposer permis
    this.robots = res.ok
      ? parseRobots(await res.text())
      : { rules: [{ allow: false, pattern: '/' }] }
  }

  allowed(url: string) {
    if (!this.robots) throw new Error('robots.txt non chargé')
    const u = new URL(url)
    return isAllowed(this.robots, `${u.pathname}${u.search}`)
  }

  async get(url: string): Promise<Fetched> {
    if (!this.allowed(url)) throw new Error(`Interdit par robots.txt : ${url}`)
    const cached = await this.cache.get(url)
    const headers: Record<string, string> = { 'user-agent': USER_AGENT }
    if (cached?.etag) headers['if-none-match'] = cached.etag
    if (cached?.lastModified) headers['if-modified-since'] = cached.lastModified
    await this.throttle()
    const res = await this.http(url, { headers })
    if (res.status === 304) return { url, body: null, changed: false }
    if (!res.ok) throw new Error(`Ten'Up ${res.status} : ${url}`)
    const body = await res.text()
    const hash = createHash('sha256').update(body).digest('hex')
    await this.cache.set({
      url,
      etag: res.headers.get('etag'),
      lastModified: res.headers.get('last-modified'),
      hash,
    })
    return { url, body, changed: cached?.hash !== hash }
  }
}
