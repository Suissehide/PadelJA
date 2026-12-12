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
 *  - jour J complet : balles, incidents, forfait, remboursement, note de frais, export MOJA.
 * Chaque relance supprime d'abord ces seules données (noms ci-dessous, licences 61…, préfixe qu'aucun test n'utilise).
 */

const CLUB = 'club-demo'
const JAP = 'jap-demo'
const NAMES = {
  past: 'Open d’automne du Lac',
  live: 'Tournoi de Noël',
  next: 'Open de printemps',
  draft: 'Nocturne du club',
  league: 'Ligue d’hiver du Lac',
  animation: 'Americano du vendredi',
  circuit: 'Circuit du Lac',
}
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
}

async function createTournament(name: string, startsOn: string, endsOn: string, events: Ev[]) {
  const courts = await prisma.court.findMany({
    where: { clubId: CLUB },
    orderBy: { position: 'asc' },
  })
  const t = await call(`/clubs/${CLUB}/tournaments`, 'POST', {
    name,
    startsOn,
    endsOn,
    courtIds: courts.map((c) => c.id),
    events: events.map((e) => ({ ...e, matchFormat: 'A1' })),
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
    where: { clubId: CLUB, name: { in: [NAMES.past, NAMES.live, NAMES.next, NAMES.draft] } },
    select: { id: true },
  })
  for (const { id } of old) {
    await prisma.payment.deleteMany({
      where: { registration: { event: { tournamentId: String(id) } } },
    })
    await prisma.tournament.deleteMany({ where: { id: String(id) } })
  }
  await prisma.league.deleteMany({ where: { clubId: CLUB, name: NAMES.league } })
  await prisma.animation.deleteMany({ where: { clubId: CLUB, name: NAMES.animation } })
  await prisma.circuit.deleteMany({ where: { clubId: CLUB, name: NAMES.circuit } })
  await prisma.invitation.deleteMany({ where: { clubId: CLUB, email: INVITED } })
  await prisma.team.deleteMany({
    where: { members: { some: { player: { licence: { startsWith: '61' } } } } },
  })
  await prisma.player.deleteMany({ where: { licence: { startsWith: '61' } } })
}

async function main() {
  await clean()
  // API compilée (dist, tenue à jour par `pnpm dev` ou `pnpm build`) : tsx n'émet pas les métadonnées d'injection
  const { AppModule } = await import('../dist/app.module.js')
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app = moduleRef.createNestApplication({ logger: ['error'] })
  await app.listen(0)
  base = await app.getUrl()

  // 0. Club Pro (posé par la plateforme) : couleur, adresse des pages, écrans TV et sponsors
  await prisma.club.update({ where: { id: CLUB }, data: { pro: true } })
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
        { id: 'accueil', name: 'Accueil', views: ['COURTS', 'NEXT', 'SPONSORS'], rotateSec: 15 },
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
    { category: 'P250', gender: 'MEN', maxTeams: 8, priceCents: 5000 },
    { category: 'P100', gender: 'WOMEN', maxTeams: 8, priceCents: 4000 },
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
    { category: 'P100', gender: 'MEN', maxTeams: 16, priceCents: 4000 },
    { category: 'P25', gender: 'WOMEN', maxTeams: 8, priceCents: 3000 },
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
  const cash = await call(`/tournaments/${live.id}/payments`)
  const paid = cash.pairs?.flatMap((p: Any) => p.payments ?? []).find((x: Any) => x.id)
  if (paid)
    await call(`/tournaments/${live.id}/payments/${paid.id}/refund`, 'POST', {
      amountCents: 1000,
      reason: 'Repas non pris, remboursé à la demande du joueur',
    })
  await audience(live.id, -1, 2, 520)

  // 3. Tournoi à venir, inscriptions ouvertes
  const next = await createTournament(NAMES.next, iso(30), iso(31), [
    { category: 'P250', gender: 'MEN', maxTeams: 16, priceCents: 5000 },
    { category: 'P100', gender: 'MIXED', maxTeams: 12, priceCents: 4000 },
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
    priceCents: 3000,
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

  // 4. Brouillon, pas encore ouvert
  await createTournament(NAMES.draft, iso(45), iso(45), [
    { category: 'P25', gender: 'MEN', maxTeams: 12, priceCents: 2500 },
    { category: 'P25', gender: 'WOMEN', maxTeams: 8, priceCents: 2500 },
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

  await app.close()
  console.log(
    [
      'Démo prête (club-demo, connexion jap-demo) :',
      `  ${NAMES.past} (${past.code}) : terminé, résultats complets`,
      `  ${NAMES.live} (${live.code}) : en cours, 7 matchs joués, 2 en jeu, convocations`,
      `  ${NAMES.next} (${next.code}) : inscriptions ouvertes, attente, à valider, désistement`,
      `  ${NAMES.draft} : brouillon`,
      `  ${NAMES.league}, ${NAMES.circuit}, ${NAMES.animation}`,
      '  Club Pro : couleur, écrans TV, sponsors, invitation en attente',
      `  Licence à essayer dans le formulaire public : ${men[0]?.licence}`,
    ].join('\n'),
  )
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
