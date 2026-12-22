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

let t: { id: string; code: string }

/** Tournoi ouvert aux inscriptions, une épreuve Dames de 4 paires (licences 85…). */
test.beforeAll(async () => {
  const created = await call('/clubs/club-demo/tournaments', 'POST', {
    name: `E2E inscription ${Date.now()}`,
    startsOn: '2027-04-10',
    endsOn: '2027-04-10',
    courtIds: [],
    events: [{ category: 'P250', gender: 'WOMEN', matchFormat: 'D2', maxTeams: 4 }],
  })
  t = { id: created.id, code: created.code }
  await call(`/tournaments/${t.id}/status`, 'POST', { status: 'REGISTRATION_OPEN' })
})

test.afterAll(async () => {
  // Retour en brouillon : le tournoi de test disparaît des pages publiques et de la recherche
  await call(`/tournaments/${t.id}/status`, 'POST', { status: 'DRAFT' })
})

test('une paire s’inscrit sur téléphone, puis se désiste depuis son lien', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  // Visiteur sans compte : le compte de dev n'est pas utilisé
  await page.addInitScript(() => localStorage.setItem('padelja_dev_user_off', '1'))
  const started = Date.now()
  await page.goto(`/t/${t.code}`)
  await page.getByText('S’inscrire en ligne').click()
  await page.getByRole('radio', { name: /P250 Dames/ }).click()

  const stamp = String(Date.now()).slice(-4)
  const fill = async (label: string, n: number, value: string) =>
    page.getByLabel(label, { exact: true }).nth(n).fill(value)
  await fill('Licence FFT', 0, `85${stamp}1`)
  await fill('Nom', 0, 'Martin')
  await fill('Prénom', 0, 'Julie')
  await fill('Licence FFT', 1, `85${stamp}2`)
  await fill('Nom', 1, 'Bernard')
  await fill('Prénom', 1, 'Chloé')
  await page.getByLabel('E-mail', { exact: true }).fill('capitaine@example.test')
  await page.getByLabel('Mobile', { exact: true }).fill('0600000000')
  await page.getByRole('checkbox').click()
  // Anti-robot : un envoi moins de 3 s après l'ouverture du formulaire est refusé
  await page.waitForTimeout(3000)
  await page
    .getByText(/^S’inscrire/)
    .last()
    .click()

  await expect(page.getByText('Inscription enregistrée')).toBeVisible()
  // Critère : une paire s'inscrit en moins d'une minute
  expect(Date.now() - started).toBeLessThan(60_000)

  await page.getByText('Gérer mon inscription').click()
  await expect(page.getByText('Inscrite', { exact: true })).toBeVisible()
  await page.getByText('Se désister').click()
  await page.getByText('Confirmer le désistement').click()
  // Place rendue : le formulaire revient, avec les 4 places de l'épreuve (relues toutes les 15 s)
  await expect(page.getByText('Inscription enregistrée')).toBeHidden()
  await expect(page.getByRole('radio', { name: /P250 Dames · 4 places/ })).toBeVisible({
    timeout: 20_000,
  })
})
