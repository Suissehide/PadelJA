import { defineConfig } from '@playwright/test'

/** Tests de bout en bout du site vitrine : outils sans compte, navigation. Le site Next est démarré s'il ne tourne pas. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3020',
    locale: 'fr-FR',
    // En local : le Chrome installé, sans télécharger de navigateur
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3020',
    reuseExistingServer: true,
    timeout: 120_000,
    env: { NEXT_PUBLIC_APP_URL: 'https://app.padelja.localhost' },
  },
})
