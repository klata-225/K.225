import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout dans un vrai navigateur, contre le vrai backend.
 *
 *   npm run test:e2e
 *
 * Playwright démarre un backend neuf (base SQLite jetable, paiements simulés,
 * codes OTP affichés) et un serveur Vite qui le relaie. E2E_PYTHON indique le
 * Python du backend (celui de l'environnement virtuel).
 */
const BACKEND_PORT = process.env.E2E_BACKEND_PORT ?? '8010';
const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT ?? '3010';
const PYTHON = process.env.E2E_PYTHON ?? 'python';

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    ...devices['Desktop Chrome'],
    locale: 'fr-FR',
    timezoneId: 'Africa/Abidjan',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: `"${PYTHON}" e2e/backend.py`,
      env: { E2E_PORT: BACKEND_PORT },
      url: `http://127.0.0.1:${BACKEND_PORT}/api/v1/document/types/`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port=${FRONTEND_PORT} --strictPort --host=127.0.0.1`,
      env: { VITE_BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}` },
      url: `http://127.0.0.1:${FRONTEND_PORT}`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
