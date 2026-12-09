import { expect, test } from '@playwright/test'

/** Site vitrine (PJA-66) : outils sans compte, liens de navigation. */
test('calculateur de tableau et barème FFT, sans compte', async ({ page }) => {
  await page.goto('/outils/tableau')
  await expect(page).toHaveTitle(/Calculateur de tableau/)
  await expect(page.getByText('FORMAT CONSEILLÉ')).toBeVisible()
  await page.getByLabel('Paires').fill('24')
  await expect(page.getByText(/fin estimée/).first()).toBeVisible()

  await page.getByText('Barème de points FFT', { exact: true }).last().click()
  await expect(page).toHaveURL(/\/outils\/bareme/)
  await page.getByRole('radio', { name: 'P100' }).last().click()
  await expect(page.getByText('1re').last()).toBeVisible()

  for (const [label, url] of [
    ['Pour les JAP', /\/jap/],
    ['Tarifs', /\/tarifs/],
  ] as const) {
    await page.getByText(label, { exact: true }).last().click()
    await expect(page).toHaveURL(url)
  }
})
