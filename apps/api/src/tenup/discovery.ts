/**
 * Découverte des tournois Ten'Up sans passer par la recherche (interdite par le robots.txt, PJA-82) :
 * sitemap des clubs → page « tournois » de chaque club → fiches des tournois.
 */
export const TENUP_ORIGIN = 'https://tenup.fft.fr'
export const CLUBS_SITEMAP = `${TENUP_ORIGIN}/clubs-sitemap/sitemap.xml`

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')

/** URLs listées par un sitemap (ou un index de sitemaps). */
export function sitemapUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1] ?? ''))
}

/** Code du club dans une URL `/club/{code}` (ou null si ce n'est pas une page de club). */
export function clubCode(url: string): string | null {
  return /\/club\/([^/?#]+)/.exec(new URL(url, TENUP_ORIGIN).pathname)?.[1] ?? null
}

export const clubTournamentsUrl = (code: string) =>
  `${TENUP_ORIGIN}/club/${encodeURIComponent(code)}/competitions/tournois`

/** Liens vers les fiches de tournoi d'une page de club, sans doublon ni page d'inscription. */
export function tournamentLinks(html: string): string[] {
  const out = new Set<string>()
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const url = new URL(decode(m[1] ?? ''), TENUP_ORIGIN)
    if (url.origin !== TENUP_ORIGIN) continue
    if (!/^\/tournoi\/[^/]+/.test(url.pathname) || url.pathname.includes('/inscription')) continue
    out.add(`${url.origin}${url.pathname.replace(/\/$/, '')}`)
  }
  return [...out]
}

/** Identifiant Ten'Up d'une fiche : le segment après `/tournoi/`. */
export const tournamentId = (url: string) =>
  /\/tournoi\/([^/?#]+)/.exec(new URL(url).pathname)?.[1] ?? url
