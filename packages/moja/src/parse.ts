import type { AgeGroup, Gender } from '@padelja/fft-rules'
import { ageCategory, canEnterAgeGroup, isPairAllowed } from '@padelja/fft-rules'
import * as XLSX from 'xlsx'
import {
  normalizeFirstName,
  normalizeLastName,
  normalizeLicence,
  parseBirthYear,
  parseRanking,
  parseSex,
  parseStatus,
  simplify,
} from './normalize'
import { BUILTIN_TEMPLATES, matchHeader, type Template } from './templates'
import type {
  MojaImport,
  MojaMetadata,
  MojaPair,
  MojaPlayer,
  MojaWarning,
  RegistrationStatus,
} from './types'

export type ParseOptions = {
  /** Gabarits enregistrés par le club, essayés avant les gabarits fournis. */
  templates?: Template[]
  /** Épreuve visée : contrôle de la mixité et de l'âge. */
  event?: { gender: Gender; ageGroup?: AgeGroup }
  /** Année sportive du tournoi (ex. 2027 pour 2026-2027), pour la catégorie d'âge. */
  sportingYear?: number
  /** Licences des arbitres du tournoi : un JAP ne joue pas son propre tournoi. */
  refereeLicences?: string[]
  rulesVersion?: string
  /** Joueurs déjà connus du club : licence retrouvée par le nom (et l'année de naissance) quand le fichier n'en a pas. */
  knownPlayers?: {
    licence: string
    lastName: string
    firstName: string
    birthYear: number | null
  }[]
}

/** Aucun gabarit reconnu : l'écran de correspondance part de cette ligne d'en-tête probable. */
export class UnknownTemplateError extends Error {
  constructor(readonly header: string[]) {
    super('Format de fichier inconnu : indique à quoi correspond chaque colonne')
  }
}

const HEADER_SCAN = 25
type Row = unknown[]

function detect(rows: Row[], templates: Template[]) {
  for (let r = 0; r < Math.min(rows.length, HEADER_SCAN); r++)
    for (const template of templates) {
      const columns = matchHeader(template, rows[r] ?? [])
      if (columns) return { template, columns, headerRow: r }
    }
  return null
}

const iso = (d: string) => {
  const [day, month, year] = d.split(/[/.-]/)
  return `${year}-${month?.padStart(2, '0')}-${day?.padStart(2, '0')}`
}

/** Nom, club, identifiant, catégorie, dates : lus dans les lignes au-dessus de l'en-tête. */
export function extractMetadata(rows: Row[]): MojaMetadata {
  const cells = rows
    .flat()
    .map((c) => String(c ?? '').trim())
    .filter(Boolean)
  const text = cells.join(' · ')
  const dates = [...text.matchAll(/\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/g)].map((m) =>
    iso(m[1] ?? ''),
  )
  const plain = simplify(text)
  return {
    name: cells.find((c) => !/^(club|date|du|le)\b/i.test(c) && /\p{L}{3}/u.test(c)) ?? null,
    club: /club\s*:?\s*([^·]+)/i.exec(text)?.[1]?.trim() ?? null,
    mojaId:
      /(?:homologation|identifiant|id tournoi|n°\s*tournoi)\D{0,6}(\d{5,})/i.exec(text)?.[1] ??
      null,
    category: /\bP(25|50|100|250|500|1000|2000|3000)\b/.exec(text)?.[0] ?? null,
    gender: /\bmixte\b/.test(plain)
      ? 'MIXED'
      : /\b(dames|femmes)\b/.test(plain)
        ? 'WOMEN'
        : /\b(messieurs|hommes)\b/.test(plain)
          ? 'MEN'
          : null,
    startsOn: dates[0] ?? null,
    endsOn: dates.at(-1) ?? null,
  }
}

function readPlayer(cells: Row, columns: Record<string, number>, suffix: '' | '1' | '2') {
  const at = (f: string) => {
    const i = columns[f + suffix]
    return i === undefined ? '' : cells[i]
  }
  const licence = String(at('licence') ?? '').replace(/\D/g, '')
  const lastName = normalizeLastName(at('lastName'))
  if (!licence && !lastName) return null
  return {
    licence: licence ? normalizeLicence(licence) : '',
    lastName,
    firstName: normalizeFirstName(at('firstName')),
    sex: parseSex(at('sex')),
    birthYear: parseBirthYear(at('birth')),
    ranking: parseRanking(at('ranking')),
  } satisfies MojaPlayer
}

/** Une feuille : liste de paires brutes (deux joueurs ou moins), statut compris. */
function readSheet(rows: Row[], options: ParseOptions, sheetStatus: RegistrationStatus) {
  const found = detect(rows, [...(options.templates ?? []), ...BUILTIN_TEMPLATES])
  if (!found) return null
  const { template, columns, headerRow } = found
  const pairs: { row: number; status: RegistrationStatus; players: (MojaPlayer | null)[] }[] = []
  let section = sheetStatus
  const byPairNumber = new Map<string, (typeof pairs)[number]>()

  for (let r = headerRow + 1; r < rows.length; r++) {
    const cells = rows[r] ?? []
    const filled = cells.filter((c) => String(c ?? '').trim())
    if (!filled.length) continue
    // Ligne de section (« Liste d'attente », « Qualifications ») : change le statut des suivantes
    if (filled.length === 1 && !/\d{5,}/.test(String(filled[0]))) {
      section = parseStatus(filled[0])
      continue
    }
    const status =
      columns.status !== undefined && String(cells[columns.status] ?? '').trim()
        ? parseStatus(cells[columns.status])
        : section
    if (template.layout === 'pair-per-row') {
      pairs.push({
        row: r + 1,
        status,
        players: [readPlayer(cells, columns, '1'), readPlayer(cells, columns, '2')],
      })
      continue
    }
    const id = String(cells[columns.pair as number] ?? '').trim() || `ligne-${r}`
    const pair = byPairNumber.get(id)
    if (pair) {
      pair.players.push(readPlayer(cells, columns, ''))
      if (status !== 'MAIN') pair.status = status
    } else {
      const created = { row: r + 1, status, players: [readPlayer(cells, columns, '')] }
      byPairNumber.set(id, created)
      pairs.push(created)
    }
  }
  return { template, metadata: extractMetadata(rows.slice(0, headerRow)), pairs }
}

/** Contrôles et clé stable ; les paires inexploitables sont écartées avec un avertissement. */
/** Rapprochement sans licence (PJA-112) : même nom et prénom, et même année de naissance si connue ; un seul candidat. */
function knownLicence(x: MojaPlayer, known: NonNullable<ParseOptions['knownPlayers']>) {
  const name = (s: string) => simplify(s)
  const hits = known.filter(
    (k) =>
      name(k.lastName) === name(x.lastName) &&
      name(k.firstName) === name(x.firstName) &&
      (!x.birthYear || !k.birthYear || k.birthYear === x.birthYear),
  )
  return hits.length === 1 ? (hits[0]?.licence ?? '') : ''
}

function finalize(
  raw: { row: number; status: RegistrationStatus; players: (MojaPlayer | null)[] }[],
  options: ParseOptions,
) {
  const warnings: MojaWarning[] = []
  const warn = (row: number | null, code: MojaWarning['code'], message: string) =>
    warnings.push({ row, code, message })
  const pairs: MojaPair[] = []
  const seenPairs = new Set<string>()
  const seenPlayers = new Map<string, number>()
  const referees = new Set((options.refereeLicences ?? []).map((l) => normalizeLicence(l)))
  const { event, sportingYear, rulesVersion } = options

  for (const p of raw) {
    const players = p.players.filter((x): x is MojaPlayer => x !== null)
    if (players.length !== 2) {
      warn(p.row, 'INCOMPLETE_PAIR', `Ligne ${p.row} : paire incomplète (${players.length} joueur)`)
      continue
    }
    for (const x of players) if (!x.licence) x.licence = knownLicence(x, options.knownPlayers ?? [])
    const missing = players.find((x) => !x.licence)
    if (missing) {
      warn(
        p.row,
        'MISSING_LICENCE',
        `Ligne ${p.row} : licence absente pour ${missing.lastName} ${missing.firstName}`,
      )
      continue
    }
    const [a, b] = players as [MojaPlayer, MojaPlayer]
    const key = [a.licence, b.licence].sort().join('-')
    if (seenPairs.has(key)) {
      warn(
        p.row,
        'DUPLICATE_PAIR',
        `Ligne ${p.row} : paire ${a.lastName} / ${b.lastName} en double`,
      )
      continue
    }
    seenPairs.add(key)
    for (const x of players) {
      const other = seenPlayers.get(x.licence)
      if (other)
        warn(
          p.row,
          'DUPLICATE_PLAYER',
          `Ligne ${p.row} : ${x.lastName} ${x.firstName} est déjà inscrit ligne ${other}`,
        )
      else seenPlayers.set(x.licence, p.row)
      if (referees.has(x.licence))
        warn(
          p.row,
          'REFEREE_PLAYING',
          `Ligne ${p.row} : ${x.lastName} ${x.firstName} arbitre ce tournoi`,
        )
      if (event?.ageGroup && sportingYear && x.birthYear) {
        const group = ageCategory(x.birthYear, sportingYear, rulesVersion)
        if (!group || !canEnterAgeGroup(group, event.ageGroup))
          warn(
            p.row,
            'AGE_MISMATCH',
            `Ligne ${p.row} : ${x.lastName} ${x.firstName} (${group ?? 'trop jeune'}) ne peut pas jouer en ${event.ageGroup}`,
          )
      }
    }
    if (event && a.sex && b.sex && !isPairAllowed(event.gender, [a.sex, b.sex]))
      warn(
        p.row,
        'MIXED_MISMATCH',
        `Ligne ${p.row} : la paire ${a.lastName} / ${b.lastName} ne correspond pas à l'épreuve`,
      )
    pairs.push({
      key,
      status: p.status,
      players: [a, b],
      weight: a.ranking && b.ranking ? a.ranking + b.ranking : null,
      row: p.row,
    })
  }
  return { pairs, warnings }
}

/** Lit des lignes déjà extraites (une feuille). Lève UnknownTemplateError si aucun gabarit ne colle. */
export function parseRows(rows: Row[], options: ParseOptions = {}): MojaImport {
  const sheet = readSheet(rows, options, 'MAIN')
  if (!sheet) throw new UnknownTemplateError(probableHeader(rows))
  return {
    template: sheet.template.id,
    layout: sheet.template.layout,
    metadata: sheet.metadata,
    ...finalize(sheet.pairs, options),
  }
}

/** Lit un export MOJA (xlsx, xls ou csv). Chaque feuille reconnue est lue ; son nom peut porter le statut. */
export function parseMojaFile(
  data: ArrayBuffer | Uint8Array,
  options: ParseOptions = {},
): MojaImport {
  const book = readBook(data instanceof Uint8Array ? data : new Uint8Array(data))
  const sheets = book.SheetNames.map((name) => {
    const rows = XLSX.utils.sheet_to_json<Row>(book.Sheets[name] as XLSX.WorkSheet, {
      header: 1,
      raw: true,
      defval: '',
    })
    return { rows, sheet: readSheet(rows, options, parseStatus(name)) }
  })
  const read = sheets.flatMap((s) => (s.sheet ? [s.sheet] : []))
  const first = read[0]
  if (!first) throw new UnknownTemplateError(probableHeader(sheets[0]?.rows ?? []))
  return {
    template: first.template.id,
    layout: first.template.layout,
    metadata: first.metadata,
    ...finalize(
      read.flatMap((s) => s.pairs),
      options,
    ),
  }
}

/** xlsx/xls tels quels ; un csv est décodé (UTF-8, sinon Windows-1252) et son séparateur deviné. */
function readBook(bytes: Uint8Array) {
  const binary =
    (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)
  if (binary) return XLSX.read(bytes, { type: 'array', cellDates: true })
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes)
  }
  const line = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const FS = [';', '\t', ','].reduce((a, b) =>
    line.split(b).length > line.split(a).length ? b : a,
  )
  return XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', FS, raw: true })
}

/** La ligne la plus remplie du haut du fichier : sans doute l'en-tête. */
function probableHeader(rows: Row[]) {
  const top = rows.slice(0, HEADER_SCAN)
  const best = top.reduce<Row>(
    (a, r) => (r.filter(Boolean).length > a.filter(Boolean).length ? r : a),
    [],
  )
  return best.map((c) => String(c ?? ''))
}
