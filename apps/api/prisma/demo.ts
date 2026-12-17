import { config } from 'dotenv'

config({ path: ['.env', '../../.env'], quiet: true })
process.env.DEV_AUTH_HEADER = 'true'

import { Test } from '@nestjs/testing'
import { type ScheduleInput, schedule } from '@padelja/scheduler'
import type { ScheduleView } from '@padelja/shared'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

/*
 * Jeu de démonstration complet (fictif), rejouable : `pnpm db:demo` (après `pnpm db:seed`).
 * Passe par l'API comme le ferait le JAP, pour que tirages, planning et classements soient cohérents :
 *  - un tournoi terminé il y a trois semaines (résultats, bilan, statistiques des joueurs) ;
 *  - un tournoi en cours aujourd'hui (matchs joués, en jeu, convocations confirmées ou refusées) ;
 *  - un tournoi à venir aux inscriptions ouvertes (paires inscrites, paiements sur place) ;
 *  - une ligue d'hiver à mi-saison, un circuit, un americano, un brouillon ;
 *  - un club Pro : couleur, écrans TV, sponsors, audience, invitation en attente ;
 *  - jour J complet : balles, incidents, forfait, abandon, match non disputé, note de frais, export MOJA ;
 *  - chaque statut de tournoi (archivé, inscriptions closes, tableaux publiés, corbeille, copie),
 *    formats TDL / TEE / TMC / poules, catégories U18 et +45, wild card, qualifications, places bloquées,
 *    encaissements espèces, CB, chèque, virement et en ligne (remboursés), animations de chaque format,
 *    et un second club pour le choix du club.
 * Chaque relance supprime d'abord ces seules données (noms ci-dessous, licences 61…, préfixe qu'aucun test n'utilise).
 */

const CLUB = 'club-demo'
/**
 * Compte du JAP démo, retrouvé par son adresse : s'il s'est connecté avant le seed (code démo), Better Auth
 * l'a créé avec un autre identifiant que « jap-demo », et le seed l'a gardé.
 */
const JAP_EMAIL = 'jap@padelja.dev'
let JAP = 'jap-demo'
const NAMES = {
  past: 'Open d’automne du Lac',
  live: 'Tournoi de Noël',
  next: 'Open de printemps',
  draft: 'Nocturne du club',
  league: 'Ligue d’hiver du Lac',
  animation: 'Americano du vendredi',
  circuit: 'Circuit du Lac',
  archived: 'Open d’été du Lac',
  closed: 'Trophée des jeunes',
  published: 'Open du Nouvel An',
  trashed: 'Nocturne annulée',
  duplicate: 'Open d’automne du Lac 2027',
  mexicano: 'Mexicano du mardi',
  montante: 'Montante du dimanche',
  mix: 'Mix de rentrée',
}
/** Second club du JAP démo : choix du club, tournois d'un autre club. */
const CLUB2 = 'club-demo-2'
/** Compte joueur démo (espace joueur) : licence 6100000, rattaché à ses tournois par l'e-mail. */
const PLAYER_EMAIL = 'joueur@padelja.dev'
const INVITED = 'nathan.roux@example.test'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

// biome-ignore lint/suspicious/noExplicitAny: réponses de plusieurs formes selon la route
type Any = any
let base = ''
async function call(path: string, method = 'GET', body?: unknown, user = JAP): Promise<Any> {
  const res = await fetch(`${base}${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-dev-user-id': user },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

const iso = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ---------- Joueurs fictifs ----------
const MEN =
  'Lucas Hugo Louis Gabriel Arthur Jules Adam Raphaël Nathan Léo Tom Paul Victor Maxime Antoine Baptiste Clément Théo Romain Julien Thomas Mathis Enzo Noah'.split(
    ' ',
  )
const WOMEN =
  'Emma Jade Louise Alice Chloé Lina Léa Manon Camille Inès Sarah Juliette Zoé Lou Clara Anna'.split(
    ' ',
  )
const LAST =
  'Martin Bernard Dubois Durand Lefebvre Moreau Laurent Simon Michel Garcia David Bertrand Roux Vincent Fournier Morel Girard André Mercier Dupont Lambert Bonnet François Martinez Legrand Garnier Faure Rousseau Blanc Guerin Muller Henry Roussel Nicolas Perrin Morin Mathieu Clement Gauthier Dumont Lopez Fontaine Chevalier Robin Masson Sanchez Gerard Nguyen'.split(
    ' ',
  )

type Player = {
  licence: string
  firstName: string
  lastName: string
  sex: 'M' | 'F'
  ranking: number
  birthYear?: number
}
const men: Player[] = MEN.map((firstName, i) => ({
  licence: String(6_100_000 + i),
  firstName,
  lastName: LAST[i] ?? 'Martin',
  sex: 'M',
  ranking: 900 + i * 410,
}))
const women: Player[] = WOMEN.map((firstName, i) => ({
  licence: String(6_110_000 + i),
  firstName,
  lastName: LAST[24 + i] ?? 'Martin',
  sex: 'F',
  ranking: 300 + i * 160,
}))
const pairs = (list: Player[], n: number, shift = 0) =>
  Array.from(
    { length: n },
    (_, i) =>
      [list[(2 * i + shift) % list.length], list[(2 * i + 1 + shift) % list.length]] as [
        Player,
        Player,
      ],
  )

// ---------- Tournois ----------
type Ev = {
  category: string
  gender: 'MEN' | 'WOMEN' | 'MIXED'
  maxTeams: number
  priceCents: number
  ageGroup?: string
  blockedSpots?: number
  /** A1 par défaut ; les jeunes jouent avec point décisif (B2). */
  matchFormat?: string
}

async function createTournament(
  name: string,
  startsOn: string,
  endsOn: string,
  events: Ev[],
  club = CLUB,
) {
  const courts = await prisma.court.findMany({
    where: { clubId: club },
    orderBy: { position: 'asc' },
  })
  const t = await call(`/clubs/${club}/tournaments`, 'POST', {
    name,
    startsOn,
    endsOn,
    courtIds: courts.map((c) => c.id),
    events: events.map((e) => ({ matchFormat: 'A1', ...e })),
  })
  return t as {
    id: string
    code: string
    events: { id: string; category: string; gender: string }[]
  }
}
const status = (id: string, s: string) => call(`/tournaments/${id}/status`, 'POST', { status: s })

async function register(tid: string, eid: string, teams: [Player, Player][], i0 = 0) {
  const ids: string[] = []
  for (const [i, players] of teams.entries()) {
    const r = await call(`/tournaments/${tid}/events/${eid}/registrations`, 'POST', {
      status: 'CONFIRMED',
      players: players.map((p, k) => ({
        ...p,
        email:
          k === 0
            ? `${p.firstName
                .toLowerCase()
                .normalize('NFD')
                .replace(/[^a-z]/g, '')}.${p.licence}@example.test`
            : null,
        phone: k === 0 ? `06${String(10_000_000 + i0 + i).slice(0, 8)}` : null,
      })),
    })
    ids.push(r.id)
  }
  await call(`/tournaments/${tid}/events/${eid}/registrations/seeding`, 'POST', {
    ncRankMen: 13_026,
    ncRankWomen: 4_501,
  })
  return ids
}

/** Planning calculé par le moteur, comme le bouton « Calculer le planning ». */
async function plan(tid: string) {
  const v: ScheduleView = await call(`/tournaments/${tid}/schedule`)
  const toMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
  const days = Math.round((Date.parse(v.endsOn) - Date.parse(v.startsOn)) / 86_400_000) + 1
  const input: ScheduleInput = {
    days: Array.from({ length: days }, (_, d) => ({
      from: d * 1440 + toMin(v.dayStartsAt),
      to: d * 1440 + toMin(v.dayEndsAt),
    })),
    courts: v.courts.map((c) => ({ id: c.id, central: c.central, unavailable: [] })),
    matches: v.matches.map((m) => ({
      id: m.id,
      teams: [m.teamAId, m.teamBId].filter((t): t is string => !!t),
      durationMin: m.durationMin,
      restMin: m.restMin,
      after: m.after,
      final: m.final,
    })),
    teamUnavailable: {},
  }
  const origin = new Date(`${v.startsOn}T00:00:00`).getTime()
  const out = schedule(input)
  await call(`/tournaments/${tid}/schedule`, 'PUT', {
    slots: out.slots.map((s) => ({
      matchId: s.matchId,
      courtId: s.courtId,
      scheduledAt: new Date(origin + s.start * 60_000).toISOString(),
      locked: false,
    })),
  })
}

/** Score réaliste, tiré de l'id du match : le favori (A) gagne 7 fois sur 10, parfois en 3 sets. */
function scoreFor(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const aWins = h % 10 < 7
  const sets = [
    [6, 3],
    [6, 4],
    [7, 5],
    [6, 2],
    [7, 6],
  ]
  const s1 = sets[h % 5] as [number, number]
  const s2 = sets[(h >>> 3) % 5] as [number, number]
  const three = (h >>> 6) % 3 === 0
  const raw: [number, number][] = three ? [s1, [s2[1], s2[0]], [6, 4]] : [s1, s2]
  return raw.map(([w, l]) => (aWins ? { a: w, b: l } : { a: l, b: w }))
}

/** Joue les matchs prêts, dans l'ordre du planning, jusqu'à `limit` matchs. */
async function play(tid: string, limit = Number.POSITIVE_INFINITY) {
  let done = 0
  for (;;) {
    const v: ScheduleView = await call(`/tournaments/${tid}/schedule`)
    const ready = v.matches
      .filter(
        (m) =>
          m.teamAId &&
          m.teamBId &&
          (m.status === 'PENDING' || m.status === 'READY' || m.status === 'CALLED'),
      )
      .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
    const m = ready[0]
    if (!m || done >= limit) return v
    await call(`/tournaments/${tid}/matches/${m.id}/score`, 'PUT', {
      score: scoreFor(m.id),
      version: m.version,
      operationId: `demo-${m.id}`,
    })
    done++
  }
}

/** Boîtes de balles ouvertes sur les matchs joués : une par match, deux pour un match en trois sets. */
async function balls(tid: string) {
  const v: ScheduleView = await call(`/tournaments/${tid}/schedule`)
  for (const m of v.matches.filter((x) => x.status === 'FINISHED'))
    await call(`/tournaments/${tid}/matches/${m.id}/balls`, 'PUT', {
      count: (m.score?.length ?? 2) > 2 ? 2 : 1,
    })
}

/** Audience de la page publique et affichages des sponsors (statistiques Club Pro), jour par jour. */
async function audience(tid: string, from: number, days: number, visitors: number) {
  for (let d = 0; d < days; d++) {
    const day = new Date(`${iso(from + d)}T00:00:00Z`)
    await prisma.audienceDay.create({
      data: { tournamentId: tid, day, visitors: Math.round(visitors * (1 - d * 0.2)) },
    })
    for (const [i, sponsor] of SPONSORS.entries())
      await prisma.sponsorStat.create({
        data: {
          clubId: CLUB,
          tournamentId: tid,
          sponsor: sponsor.name,
          day,
          views: Math.round(visitors * (0.9 - i * 0.2)),
          tvSeconds: 1800 - i * 400,
          clicks: 12 - i * 4,
        },
      })
  }
}

/** Paire inscrite par le formulaire public, comme le ferait un joueur sur son téléphone. */
const online = (eventId: string, players: [Player, Player], birthYear = 1992) =>
  call(`/public/events/${eventId}/registrations`, 'POST', {
    players: players.map((p) => ({ ...p, birthYear })),
    email: `${p0(players)}@example.test`,
    phone: '0612345678',
    availability: 'Pas avant 10 h le samedi',
    consent: true,
    website: '',
    elapsedMs: 45_000,
  })
const p0 = (players: [Player, Player]) =>
  players[0].firstName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z]/g, '')

const APP_URL = process.env.APP_URL ?? 'https://app.padelja.localhost'
const SPONSORS = [
  { name: 'Boulangerie du Lac', file: 'boulangerie-du-lac', seconds: 10 },
  { name: 'Garage Martin', file: 'garage-martin', seconds: 8 },
  { name: 'Cave des Chartrons', file: 'cave-des-chartrons', seconds: 8 },
]

async function clean() {
  const old = await prisma.tournament.findMany({
    where: {
      OR: [
        {
          clubId: CLUB,
          name: {
            in: [
              NAMES.past,
              NAMES.live,
              NAMES.next,
              NAMES.draft,
              NAMES.archived,
              NAMES.closed,
              NAMES.published,
              NAMES.trashed,
              NAMES.duplicate,
            ],
          },
        },
        { clubId: CLUB2 },
      ],
    },
    select: { id: true },
  })
  for (const { id } of old) {
    await prisma.payment.deleteMany({
      where: { registration: { event: { tournamentId: String(id) } } },
    })
    await prisma.tournament.deleteMany({ where: { id: String(id) } })
  }
  await prisma.league.deleteMany({ where: { clubId: CLUB, name: NAMES.league } })
  await prisma.animation.deleteMany({
    where: {
      clubId: CLUB,
      name: { in: [NAMES.animation, NAMES.mexicano, NAMES.montante, NAMES.mix] },
    },
  })
  await prisma.circuit.deleteMany({ where: { clubId: CLUB, name: NAMES.circuit } })
  await prisma.invitation.deleteMany({ where: { clubId: CLUB, email: INVITED } })
  await prisma.team.deleteMany({
    where: { members: { some: { player: { licence: { startsWith: '61' } } } } },
  })
  await prisma.player.deleteMany({ where: { licence: { startsWith: '61' } } })
  await prisma.club.deleteMany({ where: { id: CLUB2 } })
  await prisma.favoritePartner.deleteMany({ where: { user: { email: PLAYER_EMAIL } } })
}

async function main() {
  JAP = (await prisma.user.findUniqueOrThrow({ where: { email: JAP_EMAIL } })).id
  await clean()
  // API compilée (dist, tenue à jour par `pnpm dev` ou `pnpm build`) : tsx n'émet pas les métadonnées d'injection
  const { AppModule } = await import('../dist/app.module.js')
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app = moduleRef.createNestApplication({ logger: ['error'] })
  await app.listen(0)
  base = await app.getUrl()

  // 0. Club Pro (posé par la plateforme) : couleur, adresse des pages, écrans TV et sponsors
  await prisma.club.update({ where: { id: CLUB }, data: { pro: true, proManual: true } })
  await call(
    `/clubs/${CLUB}`,
    'PATCH',
    { color: '#1B6B45', subdomain: 'padel-lac', monthlyReport: true },
    'admin-demo',
  )
  await call(
    `/clubs/${CLUB}/tv`,
    'PUT',
    {
      channels: [
        { id: 'accueil', name: 'Accueil', views: ['COURTS', 'RESULTS', 'SPONSORS'], rotateSec: 15 },
        { id: 'bar', name: 'Bar', views: ['RESULTS', 'MAP', 'SPONSORS'], rotateSec: 20 },
      ],
      sponsors: SPONSORS.map((x) => ({
        name: x.name,
        logoUrl: `${APP_URL}/demo/${x.file}.svg`,
        seconds: x.seconds,
      })),
    },
    'admin-demo',
  )
  // Invitation d'adjoint en attente
  await call(`/clubs/${CLUB}/invitations`, 'POST', { email: INVITED, role: 'ASSISTANT' })

  // 1. Tournoi terminé il y a trois semaines
  const past = await createTournament(NAMES.past, iso(-21), iso(-20), [
    { category: 'P250', gender: 'MEN', maxTeams: 8, priceCents: 2500 },
    { category: 'P100', gender: 'WOMEN', maxTeams: 8, priceCents: 2000 },
  ])
  await status(past.id, 'REGISTRATION_OPEN')
  const [pm, pw] = past.events
  await register(past.id, String(pm?.id), pairs(men, 8))
  await register(past.id, String(pw?.id), pairs(women, 8), 20)
  await status(past.id, 'REGISTRATION_CLOSED')
  for (const e of past.events)
    await call(`/tournaments/${past.id}/events/${e.id}/draw`, 'POST', {
      format: 'TMC',
      confirm: true,
    })
  await plan(past.id)
  await status(past.id, 'DRAWS_PUBLISHED')
  await status(past.id, 'IN_PROGRESS')
  await play(past.id)
  await call(`/tournaments/${past.id}/balls/price`, 'PUT', { priceCents: 700 })
  await balls(past.id)
  await status(past.id, 'FINISHED')
  // Rapport du JA : incidents, note de frais ; puis export MOJA
  await call(`/tournaments/${past.id}/incidents`, 'POST', {
    kind: 'INCIDENT',
    text: 'Vitre de la piste P3 fêlée au 2e tour, match déplacé sur le Central.',
  })
  await call(`/tournaments/${past.id}/ja-expenses`, 'PUT', {
    lines: [
      { label: 'Indemnité journalière', quantity: 2, unitCents: 6000 },
      { label: 'Déplacement (km)', quantity: 64, unitCents: 32 },
      { label: 'Repas', quantity: 2, unitCents: 1500 },
    ],
  })
  await call(`/tournaments/${past.id}/ranking/export`, 'POST')
  await audience(past.id, -22, 3, 340)

  // 2. Tournoi en cours aujourd'hui : TMC messieurs, poules dames
  const live = await createTournament(NAMES.live, iso(0), iso(1), [
    { category: 'P100', gender: 'MEN', maxTeams: 16, priceCents: 2000 },
    { category: 'P25', gender: 'WOMEN', maxTeams: 8, priceCents: 1500 },
  ])
  await status(live.id, 'REGISTRATION_OPEN')
  const [lm, lw] = live.events
  await register(live.id, String(lm?.id), pairs(men, 8, 3), 40)
  await register(live.id, String(lw?.id), pairs(women, 6, 2), 60)
  await status(live.id, 'REGISTRATION_CLOSED')
  await call(`/tournaments/${live.id}/events/${lm?.id}/draw`, 'POST', {
    format: 'TMC',
    confirm: true,
  })
  await call(`/tournaments/${live.id}/events/${lw?.id}/pools`, 'POST', { method: 'serpentine' })
  await plan(live.id)
  await status(live.id, 'DRAWS_PUBLISHED')
  await status(live.id, 'IN_PROGRESS')
  const v = await play(live.id, 7)

  // Deux matchs en jeu sur les pistes
  const waiting = v.matches
    .filter((m) => m.teamAId && m.teamBId && m.status !== 'FINISHED' && m.status !== 'WALKOVER')
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
  for (const [i, m] of waiting.slice(0, 2).entries())
    await call(`/tournaments/${live.id}/matches/${m.id}/start`, 'POST', {
      version: m.version,
      operationId: `demo-start-${m.id}`,
      courtId: v.courts[i]?.id,
    })

  // Convocations du prochain match : envoyées, confirmées, une refusée, une confirmée par téléphone
  const conv = await call(`/tournaments/${live.id}/convocations`)
  const toConvoke = conv.teams.filter((t: Any) => t.status === 'TODO').map((t: Any) => t.teamId)
  const sent = await call(`/tournaments/${live.id}/convocations`, 'POST', {
    teamIds: toConvoke,
    channel: 'WHATSAPP',
  })
  for (const [i, s] of sent.sent.entries()) {
    const id = String(s.url).split('/c/')[1]
    if (i % 3 === 2) continue // sans réponse
    await call(`/public/convocations/${id}/response`, 'POST', {
      response: i === 1 ? 'DECLINED' : 'CONFIRMED',
    })
  }
  const silent = sent.sent[2]
  if (silent)
    await call(`/tournaments/${live.id}/convocations/teams/${silent.teamId}`, 'PUT', {
      status: 'CONFIRMED',
      channel: 'PHONE',
      comment: 'Joint par téléphone, arrive à 14 h',
    })
  // Pointage à l'accueil et encaissement sur place
  for (const t of conv.teams.slice(0, 6)) {
    await call(`/tournaments/${live.id}/convocations/check-in`, 'POST', {
      teamId: t.teamId,
      present: true,
    })
    await call(`/tournaments/${live.id}/payments/on-site`, 'POST', {
      teamId: t.teamId,
      method: t.teamId.charCodeAt(0) % 2 ? 'CASH' : 'CARD_ON_SITE',
      clientRef: `demo-pay-${t.teamId}`,
    })
  }

  // Jour J : balles, incidents, un forfait en poule, un arbitre invité, un remboursement partiel
  await call(`/tournaments/${live.id}/balls/price`, 'PUT', { priceCents: 750 })
  await balls(live.id)
  const now: ScheduleView = await call(`/tournaments/${live.id}/schedule`)
  const played = now.matches.find((m) => m.status === 'FINISHED')
  await call(`/tournaments/${live.id}/incidents`, 'POST', {
    kind: 'DISPUTE',
    text: 'Balle litigieuse sur la vitre à 5-5 : point rejoué après accord des deux paires.',
    matchId: played?.id,
  })
  await call(`/tournaments/${live.id}/incidents`, 'POST', {
    kind: 'INCIDENT',
    text: 'Éclairage de la P2 coupé 10 min, reprise à 15 h 20.',
  })
  const poolMatch = now.matches
    .filter(
      (m) =>
        m.eventId === lw?.id &&
        m.teamAId &&
        m.teamBId &&
        (m.status === 'PENDING' || m.status === 'READY'),
    )
    .at(-1)
  if (poolMatch)
    await call(`/tournaments/${live.id}/matches/${poolMatch.id}/walkover`, 'POST', {
      version: poolMatch.version,
      operationId: `demo-wo-${poolMatch.id}`,
      winner: 'a',
      kind: 'WALKOVER',
      justified: true,
      reason: 'Certificat médical présenté',
    })
  await call(`/tournaments/${live.id}/ja-expenses`, 'PUT', {
    lines: [
      { label: 'Indemnité journalière', quantity: 2, unitCents: 6000 },
      { label: 'Déplacement (km)', quantity: 48, unitCents: 32 },
    ],
  })
  await call(`/tournaments/${live.id}/referees`, 'POST', { email: 'arbitre.adjoint@example.test' })
  await audience(live.id, -1, 2, 520)

  // 3. Tournoi à venir, inscriptions ouvertes
  const next = await createTournament(NAMES.next, iso(30), iso(31), [
    { category: 'P250', gender: 'MEN', maxTeams: 16, priceCents: 2500 },
    { category: 'P100', gender: 'MIXED', maxTeams: 12, priceCents: 2000 },
  ])
  await status(next.id, 'REGISTRATION_OPEN')
  const [nm, nx] = next.events
  await register(next.id, String(nm?.id), pairs(men, 10, 1), 80)
  await register(
    next.id,
    String(nx?.id),
    Array.from({ length: 5 }, (_, i) => [men[i + 6], women[i + 3]] as [Player, Player]),
    100,
  )
  // Dames P25 complète en ligne : liste d'attente, une paire à valider (joueuse trop jeune), un désistement
  const ladies = await call(`/tournaments/${next.id}/events`, 'POST', {
    category: 'P25',
    gender: 'WOMEN',
    matchFormat: 'A1',
    maxTeams: 4,
    priceCents: 1500,
  })
  const ladyPairs = pairs(women, 6, 1)
  for (const pair of ladyPairs.slice(0, 5)) await online(ladies.id, pair)
  await online(ladies.id, [women[0], women[15]] as [Player, Player], 2015)
  const men10 = await call(`/tournaments/${next.id}/events/${nm?.id}/registrations`)
  const leaving = men10.registrations.find((r: Any) => r.status === 'CONFIRMED')
  if (leaving)
    await call(
      `/tournaments/${next.id}/events/${nm?.id}/registrations/${leaving.id}/withdraw`,
      'POST',
      { promote: false },
    )
  // Tarifs par joueur : membres du club et moins de 18 ans d'office, étudiant au choix du JAP
  await prisma.player.updateMany({
    where: { clubId: CLUB, licence: { in: men.slice(1, 8).map((p) => p.licence) } },
    data: { clubName: 'Padel Club Bordeaux Lac' },
  })
  for (const e of [nm, nx]) {
    const rates = await call(`/tournaments/${next.id}/events/${e?.id}/rates`, 'PUT', {
      rates: [
        { label: 'Membre du club', kind: 'MEMBER', priceCents: 1500 },
        { label: 'Moins de 18 ans', kind: 'YOUTH', priceCents: 1000 },
        { label: 'Étudiant', kind: 'OTHER', priceCents: 1800 },
      ],
    })
    const regs = await call(`/tournaments/${next.id}/events/${e?.id}/registrations`)
    const r = regs.registrations.find((x: Any) => x.status === 'CONFIRMED' && x.shares?.length)
    const student = rates.find((x: Any) => x.kind === 'OTHER')
    if (r && student)
      await call(
        `/tournaments/${next.id}/events/${e?.id}/registrations/${r.id}/shares/${r.shares.at(-1).id}/rate`,
        'PUT',
        { rateId: student.id },
      )
  }
  // Le joueur démo s'inscrit en ligne avec un partenaire qui paiera sa part ; deux joueurs seuls à associer
  const form = { phone: '0612345678', consent: true, website: '', elapsedMs: 45_000 }
  await call(`/public/events/${nm?.id}/registrations`, 'POST', {
    ...form,
    players: [men[0], men[21]].map((p) => ({ ...p, birthYear: 1994 })),
    email: PLAYER_EMAIL,
    partnerEmail: 'mathis.garnier@example.test',
  })
  for (const p of [men[22], men[23]] as Player[])
    await call(`/public/events/${nm?.id}/registrations`, 'POST', {
      ...form,
      players: [{ ...p, birthYear: 1990 }],
      email: `${p.firstName.toLowerCase()}.${p.licence}@example.test`,
    })

  // 4. Brouillon, pas encore ouvert
  await createTournament(NAMES.draft, iso(45), iso(45), [
    { category: 'P25', gender: 'MEN', maxTeams: 12, priceCents: 1200 },
    { category: 'P25', gender: 'WOMEN', maxTeams: 8, priceCents: 1200 },
  ])

  // 5. Circuit du club : trois étapes
  const circuit = await call(`/clubs/${CLUB}/circuits`, 'POST', {
    name: NAMES.circuit,
    scale: [100, 70, 50, 50, 35, 35, 35, 35],
    participation: 10,
    qualifiers: 8,
  })
  for (const t of [past, live, next])
    await call(`/clubs/${CLUB}/circuits/${circuit.id}/stages`, 'POST', { code: t.code })

  // 6. Americano du vendredi soir : deux tours joués
  let anim = await call(`/clubs/${CLUB}/animations`, 'POST', {
    name: NAMES.animation,
    date: iso(-2),
    format: 'AMERICANO',
    teams: false,
    courts: 2,
    names: [...men.slice(0, 4), ...women.slice(0, 4)].map((p) => `${p.firstName} ${p.lastName}`),
  })
  for (let round = 0; round < 2; round++) {
    if (anim.rounds.length <= round)
      anim = await call(`/clubs/${CLUB}/animations/${anim.id}/rounds`, 'POST')
    for (const [court, m] of anim.rounds[round].matches.entries())
      anim = await call(`/clubs/${CLUB}/animations/${anim.id}/score`, 'PUT', {
        round,
        court: m.court ?? court,
        scoreA: 13 + ((round + court) % 3),
        scoreB: 11 - ((round + court) % 3),
      })
  }

  // 7. Ligue d'hiver, aller simple, à mi-saison
  const league = await call(`/clubs/${CLUB}/leagues`, 'POST', {
    name: NAMES.league,
    level: 'P100',
    startsOn: iso(-35),
    weeks: 5,
    rounds: 1,
    teams: [
      'Les Smashers',
      'Bandeja Club',
      'Vibora Team',
      'Les Lobeurs',
      'Chiquita Crew',
      'Par 3',
    ].map((name) => ({ name, email: null })),
  })
  const today = iso(0)
  for (const m of league.matches.filter((m: Any) => m.date < today))
    await call(`/clubs/${CLUB}/leagues/${league.id}/matches/${m.id}`, 'PUT', {
      sets: scoreFor(m.id).map(({ a, b }) => ({ a: Math.min(a, 7), b: Math.min(b, 7) })),
      forfeit: null,
    })

  await more(past, live)
  await playerSpace()

  await app.close()
  console.log(
    [
      `Démo prête (club-demo, connexion ${JAP_EMAIL}) :`,
      `  ${NAMES.past} (${past.code}) : terminé, résultats complets`,
      `  ${NAMES.live} (${live.code}) : en cours, 7 matchs joués, 2 en jeu (un rappel), convocations, parts payées, offertes, saisie annulée`,
      `  ${NAMES.next} (${next.code}) : inscriptions ouvertes, tarifs réduits, joueurs seuls, attente, à valider, désistement`,
      `  ${NAMES.draft} : brouillon`,
      `  ${NAMES.league}, ${NAMES.circuit}, ${NAMES.animation}`,
      '  Club Pro : couleur, écrans TV, sponsors, invitation en attente',
      `  ${NAMES.archived} : archivé (TDL, TEE avec consolante, poules +45, abandon, disqualification)`,
      `  ${NAMES.closed} : inscriptions closes (U18, wild card, qualifications, places bloquées, étiquettes)`,
      `  ${NAMES.published} : tableaux publiés, tirage en direct entamé, piste fermée, convocations e-mail et SMS`,
      `  ${NAMES.trashed} : dans la corbeille ; ${NAMES.duplicate} : copie en brouillon`,
      `  ${NAMES.mexicano}, ${NAMES.montante}, ${NAMES.mix} ; second club (Padel Arena Mérignac)`,
      `  Espace joueur : ${PLAYER_EMAIL} (profil, partenaires favoris, tournois, paiements)`,
      `  Licence à essayer dans le formulaire public : ${men[0]?.licence}`,
    ].join('\n'),
  )
}

/** Espace joueur : profil repris à l'inscription, partenaires favoris, tournois et paiements par l'e-mail. */
async function playerSpace() {
  const user = (await prisma.user.findUniqueOrThrow({ where: { email: PLAYER_EMAIL } })).id
  const lucas = men[0] as Player
  await prisma.player.updateMany({
    where: { licence: lucas.licence },
    data: { email: PLAYER_EMAIL },
  })
  const slot = [{ from: '18:00', to: '22:00' }]
  await call(
    '/me/player',
    'PUT',
    {
      ...lucas,
      birthYear: 1994,
      clubName: 'Padel Club Bordeaux Lac',
      phone: '0612345678',
      availabilitySlots: {
        week: [slot, [], slot, [], slot, [{ from: '09:00', to: '20:00' }], []],
        exceptions: [],
      },
    },
    user,
  )
  for (const [p, email] of [
    [men[21], 'mathis.garnier@example.test'],
    [women[0], null],
  ] as const)
    await call('/me/partners', 'POST', { ...p, birthYear: 1995, email }, user)
}

type Created = Awaited<ReturnType<typeof createTournament>>

/** Inscriptions saisies par le JAP avec un statut donné (wild card, qualifications, attente). */
async function registerAs(tid: string, eid: string, teams: [Player, Player][], status: string) {
  for (const players of teams)
    await call(`/tournaments/${tid}/events/${eid}/registrations`, 'POST', { status, players })
}

/** Premier match jouable d'une épreuve, dans l'ordre du planning. */
async function readyMatch(tid: string, eventId?: string) {
  const v: ScheduleView = await call(`/tournaments/${tid}/schedule`)
  return v.matches
    .filter(
      (m) =>
        (!eventId || m.eventId === eventId) &&
        m.teamAId &&
        m.teamBId &&
        (m.status === 'PENDING' || m.status === 'READY' || m.status === 'CALLED'),
    )
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0]
}

// Joueurs de moins de 18 ans (nés en 2010-2011) et de plus de 45 ans
const juniors: Player[] = Array.from({ length: 16 }, (_, i) => ({
  licence: String(6_120_000 + i),
  firstName: (i < 10 ? MEN : WOMEN)[(i * 3) % (i < 10 ? MEN.length : WOMEN.length)] ?? 'Sam',
  lastName: LAST[(i * 7) % LAST.length] ?? 'Martin',
  sex: i < 10 ? 'M' : 'F',
  ranking: 20_000 + i * 900,
  birthYear: 2010 + (i % 2),
}))
const veterans = men.slice(12, 24).map((p) => ({ ...p, birthYear: 1972 + (p.ranking % 7) }))

/**
 * Cas complémentaires, pour que la démo montre chaque écran dans chaque état : tournoi archivé et
 * exporté, inscriptions closes, tableaux publiés avec tirage en direct, corbeille, duplication,
 * formats de tableau TDL / TEE, catégories d'âge, abandon, disqualification, match non disputé,
 * encaissements par chèque, virement et en ligne (remboursés), autres animations, second club.
 */
async function more(past: Created, live: Created) {
  // A. Open d'été : archivé, après export MOJA ; TDL, TEE (consolante) et poules des plus de 45 ans
  const summer = await createTournament(NAMES.archived, iso(-140), iso(-139), [
    { category: 'P500', gender: 'MEN', maxTeams: 8, priceCents: 3000 },
    { category: 'P250', gender: 'MIXED', maxTeams: 8, priceCents: 2500 },
    { category: 'P100', gender: 'MEN', maxTeams: 6, priceCents: 2000, ageGroup: 'PLUS_45' },
  ])
  await status(summer.id, 'REGISTRATION_OPEN')
  const [sm, sx, sv] = summer.events
  await register(summer.id, String(sm?.id), pairs(men, 8, 5), 120)
  await register(
    summer.id,
    String(sx?.id),
    Array.from({ length: 8 }, (_, i) => [men[i + 4], women[i + 6]] as [Player, Player]),
    140,
  )
  await register(summer.id, String(sv?.id), pairs(veterans, 6), 160)
  await status(summer.id, 'REGISTRATION_CLOSED')
  await call(`/tournaments/${summer.id}/events/${sm?.id}/draw`, 'POST', {
    format: 'TDL',
    confirm: true,
  })
  await call(`/tournaments/${summer.id}/events/${sx?.id}/draw`, 'POST', {
    format: 'TEE',
    confirm: true,
  })
  await call(`/tournaments/${summer.id}/events/${sv?.id}/pools`, 'POST', { method: 'byRank' })
  await plan(summer.id)
  await status(summer.id, 'DRAWS_PUBLISHED')
  await status(summer.id, 'IN_PROGRESS')
  // Un abandon (score partiel gardé) en TDL, une disqualification en poule
  const retired = await readyMatch(summer.id, sm?.id)
  if (retired)
    await call(`/tournaments/${summer.id}/matches/${retired.id}/walkover`, 'POST', {
      version: retired.version,
      operationId: `demo-ret-${retired.id}`,
      winner: 'a',
      kind: 'RETIREMENT',
      justified: true,
      reason: 'Blessure au mollet',
      partialScore: [
        { a: 6, b: 4 },
        { a: 2, b: 1 },
      ],
    })
  const dq = await readyMatch(summer.id, sv?.id)
  if (dq)
    await call(`/tournaments/${summer.id}/matches/${dq.id}/walkover`, 'POST', {
      version: dq.version,
      operationId: `demo-dq-${dq.id}`,
      winner: 'b',
      kind: 'DISQUALIFIED',
      justified: false,
      reason: 'Comportement antisportif répété',
    })
  await play(summer.id)
  await call(`/tournaments/${summer.id}/balls/price`, 'PUT', { priceCents: 700 })
  await balls(summer.id)
  await status(summer.id, 'FINISHED')
  await call(`/tournaments/${summer.id}/ranking/export`, 'POST')
  await status(summer.id, 'ARCHIVED')

  // B. Trophée des jeunes : inscriptions closes ; U18, wild card, qualifications, places bloquées
  const youth = await createTournament(NAMES.closed, iso(7), iso(8), [
    {
      category: 'P25',
      gender: 'MEN',
      maxTeams: 4,
      priceCents: 750,
      ageGroup: 'U18',
      blockedSpots: 1,
      matchFormat: 'B2',
    },
    {
      category: 'P25',
      gender: 'WOMEN',
      maxTeams: 4,
      priceCents: 750,
      ageGroup: 'U18',
      matchFormat: 'B2',
    },
  ])
  await status(youth.id, 'REGISTRATION_OPEN')
  const [ym, yw] = youth.events
  const boys = pairs(juniors.slice(0, 10), 5)
  await register(youth.id, String(ym?.id), boys.slice(0, 2), 180)
  await registerAs(youth.id, String(ym?.id), boys.slice(2, 3), 'WILDCARD')
  await registerAs(youth.id, String(ym?.id), boys.slice(3, 5), 'QUALIFYING')
  await register(youth.id, String(yw?.id), pairs(juniors.slice(10, 16), 3), 190)
  const regIds = async (eid?: string) =>
    (await call(`/tournaments/${youth.id}/events/${eid}/registrations`)).registrations.map(
      (r: Any) => r.id as string,
    )
  const ymIds = await regIds(ym?.id)
  const ywIds = await regIds(yw?.id)
  await call(`/tournaments/${youth.id}/events/${ym?.id}/registrations/${ymIds[0]}/tags`, 'PUT', {
    tags: [{ color: 'orange', label: 'Autorisation parentale' }],
  })
  await call(`/tournaments/${youth.id}/events/${yw?.id}/registrations/${ywIds[0]}/tags`, 'PUT', {
    tags: [
      { color: 'vert', label: 'Payé' },
      { color: 'bleu', label: 'Covoiturage' },
    ],
  })
  await call(
    `/tournaments/${youth.id}/events/${yw?.id}/registrations/${ywIds[1]}/players/1/hide-name`,
    'PUT',
    { hideName: true },
  )
  await status(youth.id, 'REGISTRATION_CLOSED')

  // C. Open du Nouvel An : tableaux publiés, tirage en direct entamé, piste fermée, convocations
  const ny = await createTournament(NAMES.published, iso(3), iso(4), [
    { category: 'P250', gender: 'MEN', maxTeams: 8, priceCents: 2500 },
    { category: 'P100', gender: 'WOMEN', maxTeams: 8, priceCents: 2000 },
  ])
  await status(ny.id, 'REGISTRATION_OPEN')
  const [nym, nyw] = ny.events
  await register(ny.id, String(nym?.id), pairs(men, 8, 7), 200)
  await register(ny.id, String(nyw?.id), pairs(women, 8, 3), 220)
  await status(ny.id, 'REGISTRATION_CLOSED')
  for (const [e, format] of [
    [nym, 'TDL'],
    [nyw, 'TMC'],
  ] as const)
    await call(`/tournaments/${ny.id}/events/${e?.id}/draw`, 'POST', { format, confirm: true })
  const nyCourts = await prisma.court.findMany({
    where: { clubId: CLUB },
    orderBy: { position: 'asc' },
  })
  const closed = nyCourts.at(-2)
  if (closed)
    await call(`/tournaments/${ny.id}/schedule/court-closures`, 'PUT', {
      closures: [{ courtId: closed.id, date: iso(3), from: '09:00', to: '12:00' }],
    })
  await plan(ny.id)
  await status(ny.id, 'DRAWS_PUBLISHED')
  await call(`/tournaments/${ny.id}/events/${nym?.id}/draw/reveal`, 'POST', { action: 'start' })
  for (let i = 0; i < 2; i++)
    await call(`/tournaments/${ny.id}/events/${nym?.id}/draw/reveal`, 'POST', { action: 'next' })
  const nyConv = await call(`/tournaments/${ny.id}/convocations`)
  const nyTeams = nyConv.teams.map((t: Any) => t.teamId)
  await call(`/tournaments/${ny.id}/convocations`, 'POST', {
    teamIds: nyTeams.slice(0, 6),
    channel: 'EMAIL',
  })
  await call(`/tournaments/${ny.id}/convocations`, 'POST', {
    teamIds: nyTeams.slice(6, 10),
    channel: 'SMS',
    sendAt: new Date(`${iso(2)}T18:00:00`).toISOString(),
  })

  // D. Corbeille et duplication
  const rain = await createTournament(NAMES.trashed, iso(10), iso(10), [
    { category: 'P25', gender: 'MIXED', maxTeams: 8, priceCents: 1000 },
  ])
  await status(rain.id, 'REGISTRATION_OPEN')
  await register(
    rain.id,
    String(rain.events[0]?.id),
    Array.from({ length: 4 }, (_, i) => [men[i + 14], women[i + 8]] as [Player, Player]),
    240,
  )
  await call(`/tournaments/${rain.id}/trash`, 'POST', {
    reason: 'Pistes extérieures inondées, tournoi reporté au printemps',
  })
  await call(`/tournaments/${past.id}/duplicate`, 'POST', {
    startsOn: iso(343),
    name: NAMES.duplicate,
  })

  // E. Tournoi en cours : abandon, match non disputé, convocation sur place, chèque, virement, en ligne
  const [lm] = live.events
  const ret = await readyMatch(live.id, lm?.id)
  if (ret)
    await call(`/tournaments/${live.id}/matches/${ret.id}/walkover`, 'POST', {
      version: ret.version,
      operationId: `demo-ret-${ret.id}`,
      winner: 'b',
      kind: 'RETIREMENT',
      justified: true,
      reason: 'Douleur au poignet',
      partialScore: [
        { a: 3, b: 6 },
        { a: 1, b: 2 },
      ],
    })
  const skipped = await readyMatch(live.id, lm?.id)
  if (skipped)
    await call(`/tournaments/${live.id}/matches/${skipped.id}/not-played`, 'POST', {
      version: skipped.version,
      operationId: `demo-np-${skipped.id}`,
    })
  const conv = await call(`/tournaments/${live.id}/convocations`)
  const onsite = conv.teams.find(
    (t: Any) => t.match && !['CONFIRMED', 'DECLINED'].includes(t.status),
  )
  if (onsite)
    await call(`/tournaments/${live.id}/convocations/teams/${onsite.teamId}`, 'PUT', {
      status: 'CONFIRMED',
      channel: 'ONSITE',
      comment: 'Prévenue à l’accueil à son arrivée',
    })
  const due = conv.teams.filter((t: Any) => t.dueCents > 0)
  for (const [i, t] of due.slice(0, 2).entries())
    await call(`/tournaments/${live.id}/payments/on-site`, 'POST', {
      teamId: t.teamId,
      method: i ? 'TRANSFER' : 'CHECK',
      clientRef: `demo-pay-${t.teamId}`,
    })
  // Paiements en ligne (Stripe) : payé, remboursé en partie, remboursé ; écrits directement (pas de Stripe ici)
  const regs = await prisma.registration.findMany({
    where: { event: { tournamentId: live.id }, status: 'CONFIRMED', payments: { none: {} } },
    orderBy: { createdAt: 'asc' },
    take: 5,
    select: {
      id: true,
      teamId: true,
      shares: { orderBy: { createdAt: 'asc' }, select: { id: true, priceCents: true } },
    },
  })
  const onlineStates = [
    { status: 'SUCCEEDED', refunded: 0 },
    { status: 'PARTIALLY_REFUNDED', refunded: 0.5 },
    { status: 'REFUNDED', refunded: 1 },
  ] as const
  for (const [i, r] of regs.slice(0, 3).entries()) {
    const o = onlineStates[i]
    if (!o) continue
    const pair = r.shares.reduce((sum, s) => sum + s.priceCents, 0)
    await prisma.payment.create({
      data: {
        registrationId: r.id,
        amountCents: pair,
        feeCents: 100,
        method: 'ONLINE',
        status: o.status,
        refundedCents: Math.round(pair * o.refunded),
        stripePaymentIntentId: `pi_demo_${r.id}`,
      },
    })
  }
  // Parts : un joueur a payé la sienne en ligne, son partenaire pas encore
  const [half, mixed] = regs.slice(3)
  const halfShare = half?.shares[0]
  if (half && halfShare)
    await prisma.payment.create({
      data: {
        registrationId: half.id,
        shareId: halfShare.id,
        amountCents: halfShare.priceCents,
        feeCents: 60,
        method: 'ONLINE',
        status: 'SUCCEEDED',
        stripePaymentIntentId: `pi_demo_${halfShare.id}`,
      },
    })
  // Part offerte par l'organisateur, et une saisie d'espèces annulée par le JAP
  if (mixed?.shares[0] && mixed.shares[1]) {
    await call(`/tournaments/${live.id}/payments/on-site`, 'POST', {
      teamId: mixed.teamId,
      shareId: mixed.shares[0].id,
      method: 'WAIVED',
      note: 'Joueur de l’équipe d’organisation',
      clientRef: `demo-waived-${mixed.id}`,
    })
    await call(`/tournaments/${live.id}/payments/on-site`, 'POST', {
      teamId: mixed.teamId,
      shareId: mixed.shares[1].id,
      method: 'CASH',
      clientRef: `demo-cash-${mixed.id}`,
    })
    const cash = await prisma.payment.findFirstOrThrow({
      where: { registrationId: mixed.id, method: 'CASH' },
    })
    await call(`/tournaments/${live.id}/payments/${cash.id}`, 'PATCH', {
      status: 'CANCELLED',
      note: 'Saisi sur la mauvaise paire',
    })
  }

  // Rappel d'un match appelé : la paire absente clignote sur l'écran TV
  const onCourt = (await call(`/tournaments/${live.id}/schedule`)).matches.find(
    (m: Any) => m.status === 'IN_PROGRESS' && m.teamBId,
  )
  if (onCourt)
    await call(`/tournaments/${live.id}/matches/${onCourt.id}/recall`, 'POST', {
      teamIds: [onCourt.teamBId],
    })

  // F. Autres animations : mexicano en cours, montante terminée, mix par équipes
  const names = (list: Player[]) => list.map((p) => `${p.firstName} ${p.lastName}`)
  let mex = await call(`/clubs/${CLUB}/animations`, 'POST', {
    name: NAMES.mexicano,
    date: iso(0),
    format: 'MEXICANO',
    teams: false,
    courts: 2,
    names: names([...men.slice(8, 12), ...women.slice(4, 8)]),
  })
  if (!mex.rounds.length) mex = await call(`/clubs/${CLUB}/animations/${mex.id}/rounds`, 'POST')
  for (const [court, m] of mex.rounds[0].matches.entries())
    mex = await call(`/clubs/${CLUB}/animations/${mex.id}/score`, 'PUT', {
      round: 0,
      court: m.court ?? court,
      scoreA: 14 + court,
      scoreB: 10 - court,
    })
  let mont = await call(`/clubs/${CLUB}/animations`, 'POST', {
    name: NAMES.montante,
    date: iso(-9),
    format: 'MONTANTE',
    teams: false,
    courts: 3,
    names: names([...men.slice(0, 6), ...women.slice(8, 14)]),
  })
  for (let round = 0; round < 2; round++) {
    if (mont.rounds.length <= round)
      mont = await call(`/clubs/${CLUB}/animations/${mont.id}/rounds`, 'POST')
    for (const [court, m] of mont.rounds[round].matches.entries())
      mont = await call(`/clubs/${CLUB}/animations/${mont.id}/score`, 'PUT', {
        round,
        court: m.court ?? court,
        scoreA: 6,
        scoreB: 3 + ((round + court) % 3),
      })
  }
  await call(`/clubs/${CLUB}/animations/${mont.id}/finish`, 'POST')
  await call(`/clubs/${CLUB}/animations`, 'POST', {
    name: NAMES.mix,
    date: iso(12),
    format: 'MIX',
    teams: true,
    courts: 2,
    mixRounds: 3,
    names: Array.from(
      { length: 4 },
      (_, i) => `${men[i + 16]?.firstName} / ${women[i + 12]?.firstName}`,
    ),
  })

  // G. Second club du JAP démo : choix du club, un tournoi aux inscriptions ouvertes
  await prisma.club.create({
    data: {
      id: CLUB2,
      name: 'Padel Arena Mérignac',
      address: '3 rue de l’Aéroport',
      city: 'Mérignac',
      dpaVersion: (await prisma.club.findUniqueOrThrow({ where: { id: CLUB } })).dpaVersion,
      dpaAcceptedAt: new Date(),
      dpaAcceptedById: JAP,
      courts: {
        create: ['Piste 1', 'Piste 2', 'Piste 3'].map((name, position) => ({ name, position })),
      },
      memberships: { create: { userId: JAP, role: 'JAP' } },
    },
  })
  const arena = await createTournament(
    'Open de la Arena',
    iso(14),
    iso(14),
    [{ category: 'P100', gender: 'MEN', maxTeams: 12, priceCents: 1750 }],
    CLUB2,
  )
  await status(arena.id, 'REGISTRATION_OPEN')
  await register(arena.id, String(arena.events[0]?.id), pairs(men, 6, 9), 260)
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
