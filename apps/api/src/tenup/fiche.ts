import type { TenupTournament } from '@padelja/shared'

/**
 * Lecture d'une fiche tournoi Ten'Up (relevée le 20/12/2026 sur des fiches padel réelles).
 * La page est rendue par Next.js : les données du tournoi sont dans les morceaux
 * `self.__next_f.push([1, "…"])`, sous la forme d'un objet `{ pratique, entete, tournoi,
 * epreuvesEnTete, epreuves }`. On n'en garde que le nom, les dates, le club, la ville, les épreuves
 * et la clôture des inscriptions : jamais le juge-arbitre, le correspondant ni la description.
 */

const NATURE: Record<string, TenupTournament['events'][number]['gender']> = {
  DM: 'MEN',
  DD: 'WOMEN',
  DX: 'MIXED',
}

type RawEvent = {
  nature?: string
  categorie?: string
  dateClotureInscription?: string | null
  nbParticipantsMax?: number | null
  tarifAdulte?: number | null
}
type RawFiche = {
  pratique?: string
  entete?: { libelle?: string; dateDebut?: string; dateFin?: string }
  tournoi?: { club?: { nom?: string } | string | null; ville?: string | null }
  epreuves?: RawEvent[]
}

/** Texte des morceaux de données Next.js de la page, mis bout à bout. */
export function nextData(html: string): string {
  const out: string[] = []
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out.push(JSON.parse(m[1] ?? '""'))
    } catch {
      // morceau illisible : ignoré
    }
  }
  return out.join('')
}

/** Objet JSON qui contient `key` (accolades comptées hors chaînes). */
export function enclosingObject(text: string, key: string): unknown {
  const at = text.indexOf(key)
  if (at < 0) return null
  // Début : on remonte jusqu'à l'accolade ouvrante qui contient la clé
  let depth = 0
  let start = -1
  for (let i = at; i >= 0; i--) {
    const c = text[i]
    if (c === '}') depth++
    else if (c === '{') {
      if (depth === 0) {
        start = i
        break
      }
      depth--
    }
  }
  if (start < 0) return null
  // Fin : accolade fermante correspondante, en sautant les chaînes
  depth = 0
  let inString = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (inString) {
      if (c === '\\') i++
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1))
      } catch {
        return null
      }
    }
  }
  return null
}

const isoDay = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null

/** Fiche lue, ou null si la page n'a pas la forme attendue (Ten'Up a changé, ou pas du padel). */
export function parseTournament(html: string): TenupTournament | null {
  const raw = enclosingObject(nextData(html), '"epreuves":') as RawFiche | null
  if (!raw?.entete || !Array.isArray(raw.epreuves)) return null
  if (raw.pratique && raw.pratique !== 'PADEL') return null
  const { libelle, dateDebut, dateFin } = raw.entete
  const startsOn = isoDay(dateDebut)
  if (!libelle || !startsOn) return null
  const club = raw.tournoi?.club
  const seen = new Set<string>()
  const events: TenupTournament['events'] = []
  for (const e of raw.epreuves) {
    const gender = NATURE[e.nature ?? '']
    if (!gender || !/^P\d+$/.test(e.categorie ?? '')) continue
    const key = `${e.categorie}-${gender}`
    if (seen.has(key)) continue
    seen.add(key)
    events.push({
      category: e.categorie as string,
      gender,
      maxTeams: e.nbParticipantsMax && e.nbParticipantsMax >= 4 ? e.nbParticipantsMax : null,
      priceCents:
        typeof e.tarifAdulte === 'number' && e.tarifAdulte >= 0
          ? Math.round(e.tarifAdulte * 100)
          : null,
    })
  }
  const closes = raw.epreuves
    .map((e) => isoDay(e.dateClotureInscription))
    .filter((d): d is string => !!d)
    .sort()
  return {
    name: libelle.trim().slice(0, 200),
    startsOn,
    endsOn: isoDay(dateFin) ?? startsOn,
    club: (typeof club === 'string' ? club : (club?.nom ?? '')).trim().slice(0, 200),
    city: (raw.tournoi?.ville ?? '').trim().slice(0, 120),
    events,
    registrationClosesAt: closes[0] ?? null,
  }
}
