// Données du parcours mobile Maestro (PJA-47), dans un club dédié (jamais club-demo).
// `setup` écrit l'id du tournoi ; `verify <id>` vérifie le pointage côté API ; `cleanup` efface le club.
import { testPrisma } from '../src/test/db'

const API = process.env.E2E_API_URL ?? 'http://localhost:3000'
const CLUB = 'club-mobile-e2e'
const prisma = testPrisma()
// biome-ignore lint/suspicious/noExplicitAny: réponses JSON lues champ par champ
const call = async (path: string, method = 'GET', body?: unknown): Promise<any> => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}
const cleanup = async () => {
  await prisma.tournament.deleteMany({ where: { clubId: CLUB } })
  await prisma.team.deleteMany({ where: { members: { some: { player: { clubId: CLUB } } } } })
  await prisma.club.deleteMany({ where: { id: CLUB } })
}

const [mode, id] = process.argv.slice(2)
try {
  if (mode === 'verify') {
    const list = await call(`/tournaments/${id}/convocations`)
    const n = list.teams.filter((x: { checkedInAt: string | null }) => x.checkedInAt).length
    if (n !== 1) throw new Error(`Attendu 1 paire pointée côté API, trouvé ${n}`)
    console.log('OK : pointage hors ligne rejoué, 1 paire pointée')
  } else if (mode === 'cleanup') {
    await cleanup()
  } else {
    await cleanup()
    await prisma.club.create({
      data: {
        id: CLUB,
        name: 'Mobile e2e',
        dpaVersion: 'test',
        dpaAcceptedAt: new Date(),
        memberships: { create: { userId: 'jap-demo', role: 'JAP' } },
      },
    })
    const court = await prisma.court.create({ data: { clubId: CLUB, name: 'P1', position: 1 } })
    const t = await call(`/clubs/${CLUB}/tournaments`, 'POST', {
      name: 'E2E mobile',
      startsOn: '2027-03-06',
      endsOn: '2027-03-06',
      courtIds: [court.id],
      events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
    })
    const ev = `/tournaments/${t.id}/events/${t.events[0].id}`
    for (let i = 0; i < 4; i++)
      await call(`${ev}/registrations`, 'POST', {
        status: 'CONFIRMED',
        players: [0, 1].map((k) => ({
          licence: String(7_800_000 + i * 2 + k),
          firstName: 'Mobile',
          lastName: `Joueur${i}${k}`,
          sex: 'M',
          ranking: 100 + i * 50 + k,
        })),
      })
    await call(`${ev}/registrations/seeding`, 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
    const draw = await call(`${ev}/draw`, 'POST', { format: 'TMC' })
    const day = new Date()
    day.setHours(9, 0, 0, 0)
    await call(`/tournaments/${t.id}/schedule`, 'PUT', {
      slots: draw.matches.map((m: { id: string }, i: number) => ({
        matchId: m.id,
        courtId: court.id,
        scheduledAt: new Date(day.getTime() + i * 3_600_000).toISOString(),
        locked: false,
      })),
    })
    console.log(t.id)
  }
} finally {
  await prisma.$disconnect()
}
