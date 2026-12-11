import { expect, test } from '@playwright/test'

const API = process.env.E2E_API_URL ?? 'http://localhost:3000'
const jap = { 'content-type': 'application/json', 'x-dev-user-id': 'jap-demo' }
// biome-ignore lint/suspicious/noExplicitAny: réponses JSON de l'API
const call = async (path: string, method = 'GET', body?: unknown): Promise<any> => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: jap,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return res.json()
}

let t: { id: string; code: string; name: string }
let eventId = ''

/** Tournoi de test : 4 paires (licences 88…), un tableau, ouvert au public. */
test.beforeAll(async () => {
  const name = `E2E jour J ${Date.now()}`
  const courts = (await call('/clubs/club-demo/courts')) as { id: string }[]
  const created = await call('/clubs/club-demo/tournaments', 'POST', {
    name,
    startsOn: '2027-03-06',
    endsOn: '2027-03-06',
    courtIds: courts.map((c) => c.id),
    events: [{ category: 'P100', gender: 'MEN', matchFormat: 'D2', maxTeams: 4 }],
  })
  t = { id: created.id, code: created.code, name }
  eventId = created.events[0].id
  const ev = `/tournaments/${t.id}/events/${eventId}`
  for (let i = 0; i < 4; i++)
    await call(`${ev}/registrations`, 'POST', {
      status: 'CONFIRMED',
      players: [0, 1].map((k) => ({
        licence: String(8_800_000 + i * 2 + k),
        firstName: 'E2e',
        lastName: `Joueur${i}${k}`,
        sex: 'M',
        ranking: 100 + i * 50 + k,
      })),
    })
  await call(`${ev}/registrations/seeding`, 'POST', { ncRankMen: 13_026, ncRankWomen: 4_501 })
  const draw = await call(`${ev}/draw`, 'POST', { format: 'TMC', confirm: true })
  // Matchs du jour programmés : le pointage n'affiche que les paires attendues
  const day = new Date()
  day.setHours(9, 0, 0, 0)
  await call(`/tournaments/${t.id}/schedule`, 'PUT', {
    slots: draw.matches.map((m: { id: string }, i: number) => ({
      matchId: m.id,
      courtId: courts[0]?.id ?? null,
      scheduledAt: new Date(day.getTime() + i * 3_600_000).toISOString(),
      locked: false,
    })),
  })
  await call(`/tournaments/${t.id}/status`, 'POST', { status: 'REGISTRATION_OPEN' })
})

test.afterAll(async () => {
  // Retour en brouillon : le tournoi de test disparaît des pages publiques et de la recherche
  await call(`/tournaments/${t.id}/status`, 'POST', { status: 'DRAFT' })
})

test('page publique : tableau, puis score en direct en moins de 5 s', async ({ page }) => {
  await page.goto(`/t/${t.code}`)
  await expect(page.getByText(t.name)).toBeVisible()
  await page.getByRole('tab', { name: 'Tableaux' }).click()
  await expect(page.getByText('JOUEUR00 / JOUEUR01', { exact: false }).first()).toBeVisible()

  const draw = await call(`/tournaments/${t.id}/events/${eventId}/draw`)
  const m = draw.matches.find((x: { status: string }) => x.status === 'READY')
  const scored = await call(`/tournaments/${t.id}/matches/${m.id}/score`, 'PUT', {
    score: [{ a: 9, b: 4 }],
    version: m.version,
    operationId: crypto.randomUUID(),
  })
  expect(scored.status).toBe('FINISHED')
  // Mobile : « 9-4 » ; bureau : un chiffre par paire dans la case du tableau
  await expect(page.getByText(/^9(-4)?$/).first()).toBeVisible({ timeout: 5_000 })
})

test('mode TV : nom du tournoi et rotation des vues', async ({ page }) => {
  await page.goto(`/tv/${t.code}`)
  await expect(page.getByText(t.name.toUpperCase(), { exact: false })).toBeVisible()
  await expect(page.getByText('ENSUITE')).toBeVisible()
  await expect(page.getByText(/CLASSEMENTS|RÉSULTATS/)).toBeVisible({ timeout: 20_000 })
})

test('pointage hors ligne : mis en file, envoyé au retour du réseau', async ({ page, context }) => {
  await page.goto(`/pointage/${t.id}`)
  await expect(page.getByText('JOUEUR00 / JOUEUR01').first()).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('checkbox').first().click()
  await expect(page.getByText('Hors ligne · 1 action en attente')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('en attente')).toBeHidden({ timeout: 20_000 })
  const list = await call(`/tournaments/${t.id}/convocations`)
  expect(list.teams.filter((x: { checkedInAt: string | null }) => x.checkedInAt)).toHaveLength(1)
})
