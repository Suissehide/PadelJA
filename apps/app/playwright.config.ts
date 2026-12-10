import { defineConfig } from '@playwright/test'

/**
 * Tests de bout en bout du web (PJA-47) : page publique, mode TV, pointage hors ligne.
 * L'API (DEV_AUTH_HEADER=true, base du seed) et le web Expo sont démarrés s'ils ne tournent pas déjà.
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:3000'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:8081',
    // Les parcours vérifient les textes français ; la page suit la langue du navigateur (PJA-101)
    locale: 'fr-FR',
    // En local, l'API peut passer par Caddy (https://api.padelja.localhost, certificat local)
    ignoreHTTPSErrors: true,
    // En local : le Chrome installé, sans télécharger de navigateur
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @padelja/api dev',
      url: `${API}/health`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { DEV_AUTH_HEADER: 'true' },
    },
    {
      command: 'npx expo start --web --port 8081',
      url: 'http://localhost:8081',
      reuseExistingServer: true,
      timeout: 180_000,
      env: { CI: '1', EXPO_PUBLIC_API_URL: API, EXPO_PUBLIC_DEV_USER_ID: 'jap-demo' },
    },
  ],
})
