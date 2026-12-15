import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout dans un vrai navigateur, contre le vrai backend.
 *
 *   npm run test:e2e          les deux projets ci-dessous
 *   npm run test:e2e:dev      serveur de développement Vite seulement
 *   npm run test:e2e:build    site construit seulement
 *
 * Playwright démarre un backend neuf (base SQLite jetable, paiements simulés,
 * codes OTP affichés, SMS notés dans une boîte de test) puis deux frontaux qui
 * le relaient :
 * - « dev » : le serveur de développement Vite ;
 * - « build » : le site construit (vite build) servi par vite preview, comme en
 *   production : modules découpés, CSP active, service worker enregistré.
 * E2E_PYTHON indique le Python du backend (celui de l'environnement virtuel).
 *
 * Chaque exécution a son propre dossier temporaire (base, fichiers envoyés,
 * boîte SMS, site construit) : deux suites lancées en même temps ne se gênent
 * pas. Il est supprimé à la fin de l'exécution.
 */
const BACKEND_PORT = process.env.E2E_BACKEND_PORT ?? '8765';
const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT ?? '3765';
const BUILD_PORT = process.env.E2E_BUILD_PORT ?? '4765';
const PYTHON = process.env.E2E_PYTHON ?? 'python';
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

// Choisi une seule fois par le processus principal ; les workers en héritent
// par l'environnement (la configuration est relue dans chaque worker).
if (!process.env.E2E_DIR) {
  process.env.E2E_DIR = path.join(os.tmpdir(), `klata_e2e_${process.pid}_${Date.now().toString(36)}`);
  const dossier = process.env.E2E_DIR;
  // Créé par e2e/backend.py au démarrage (rien sur le disque si la configuration est seulement lue, ex. par l'éditeur).
  // Fin de l'exécution (serveurs déjà arrêtés) : plus rien sur le disque
  process.on('exit', () => {
    try {
      fs.rmSync(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Fichier encore verrouillé (Windows) : backend.py le supprime au prochain lancement
    }
  });
}
const DOSSIER = process.env.E2E_DIR;
process.env.E2E_DB ??= path.join(DOSSIER, 'base.sqlite3');
process.env.E2E_MEDIA ??= path.join(DOSSIER, 'media');
process.env.E2E_SMS ??= path.join(DOSSIER, 'sms.jsonl');
const SITE = path.join(DOSSIER, 'site');

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    locale: 'fr-FR',
    timezoneId: 'Africa/Abidjan',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // E2E_RALENTI : pause en millisecondes entre deux actions, pour suivre le test à l'écran (--headed)
    launchOptions: { slowMo: Number(process.env.E2E_RALENTI ?? 0) },
  },
  projects: [
    {
      name: 'dev',
      use: { baseURL: `http://127.0.0.1:${FRONTEND_PORT}` },
      // Service worker, modules découpés et CSP n'existent que dans le site construit
      testIgnore: /site-construit\.spec\.ts/,
    },
    {
      name: 'build',
      use: { baseURL: `http://127.0.0.1:${BUILD_PORT}` },
    },
  ],
  webServer: [
    {
      command: `"${PYTHON}" e2e/backend.py`,
      env: { E2E_PORT: BACKEND_PORT },
      url: `${BACKEND_URL}/api/v1/document/types/`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port=${FRONTEND_PORT} --strictPort --host=127.0.0.1`,
      env: { VITE_BACKEND_URL: BACKEND_URL },
      url: `http://127.0.0.1:${FRONTEND_PORT}`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      // API sur la même origine (relais de vite preview, comme le proxy du serveur web en production)
      command: `npx vite build --outDir "${SITE}" --emptyOutDir && npx vite preview --outDir "${SITE}" --port=${BUILD_PORT} --strictPort --host=127.0.0.1`,
      // Seul écart avec la production : le paiement Jèko est simulé (comme PAIEMENT_MODE côté backend)
      env: { VITE_BACKEND_URL: BACKEND_URL, VITE_PAIEMENT_SIMULE: 'true' },
      url: `http://127.0.0.1:${BUILD_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
