import { expect, test } from '@playwright/test'

/** Langues : adresses /en et /es, liens et référencement dans la langue de la page. */
test('vitrine en anglais et en espagnol', async ({ page }) => {
  await page.goto('/en/tarifs')
  await expect(page).toHaveTitle('Pricing · Padel JA')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('link[hreflang="es"]')).toHaveAttribute('href', /\/es\/tarifs$/)
  await expect(page.getByText('Payment collected by the club')).toBeVisible()
  await page.getByText('Free tools', { exact: true }).first().click()
  await expect(page).toHaveURL(/\/en\/outils$/)
  await page.getByLabel('Español').first().click()
  await expect(page).toHaveURL(/\/es\/outils$/)
  await expect(page.getByText('Calculadora de cuadros →')).toBeVisible()
  await page.getByLabel('Français').first().click()
  await expect(page).toHaveURL(/\/outils$/)
  await expect(page).not.toHaveURL(/\/(fr|es|en)\//)
})

/** Site vitrine (PJA-66) : outils sans compte, liens de navigation. */
test('calculateur de tableau et barème FFT, sans compte', async ({ page }) => {
  await page.goto('/outils/tableau')
  await expect(page).toHaveTitle(/Calculateur de tableau/)
  await expect(page.getByText('FORMAT CONSEILLÉ')).toBeVisible()
  await page.getByLabel('Paires').fill('24')
  await expect(page.getByText(/fin estimée/).first()).toBeVisible()

  await page.goto('/outils/bareme')
  await page.getByRole('radio', { name: 'P100' }).last().click()
  await expect(page.getByText('1re').last()).toBeVisible()

  await page.getByRole('button', { name: 'Pour qui', exact: true }).click()
  await page.getByText('Juges-arbitres', { exact: true }).locator('visible=true').first().click()
  await expect(page).toHaveURL(/\/jap/)
  await page.getByRole('button', { name: 'Fonctionnalités', exact: true }).click()
  await page.getByText('Saisie du score', { exact: true }).locator('visible=true').first().click()
  await expect(page).toHaveURL(/\/saisie-score-direct-padel/)
  await expect(page.getByText('En 3 étapes').last()).toBeVisible()
  await page.getByText('Tarifs', { exact: true }).locator('visible=true').first().click()
  await expect(page).toHaveURL(/\/tarifs/)

  // Les liens vers l'app partent sur son sous-domaine
  await expect(page.getByText('Connexion', { exact: true }).first()).toHaveAttribute(
    'href',
    'https://app.padelja.localhost/connexion',
  )
})
