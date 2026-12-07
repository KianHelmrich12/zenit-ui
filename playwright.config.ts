import { defineConfig, devices } from '@playwright/test';

/**
 * Demo-App auf einem eigenen Port, damit ein laufendes `ng serve` nicht stoert.
 * `E2E_PORT` legt einen abweichenden Port fest; dann startet der Lauf immer
 * einen eigenen Server, statt einen fremden mitzubenutzen.
 */
const EIGENER_PORT = process.env['E2E_PORT'];
const PORT = Number(EIGENER_PORT ?? 4310);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  // beispiel.spec.ts prueft die Beispiel-App auf einem eigenen Port und mit
  // eigenen Routen; sie laeuft ueber playwright.beispiel.config.ts.
  testIgnore: 'beispiel.spec.ts',
  // Bilder liegen als e2e/screenshots/<route>-<breite>.png. Ohne {platform}:
  // geprueft wird nur unter Windows.
  snapshotPathTemplate: 'e2e/screenshots/{arg}{ext}',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  // In der CI einmal wiederholen: auf dem Windows-Runner blieb einmal eine Seite 90 s ohne
  // h1, die davor und danach sofort lud (lokal in fünf Läufen nicht nachstellbar). Ein Test,
  // der erst im zweiten Versuch besteht, steht im Bericht als "flaky" und bleibt sichtbar.
  retries: process.env['CI'] ? 1 : 0,
  expect: { timeout: 15_000 },
  // A test.only committed by mistake would shrink the CI run to one green test.
  forbidOnly: !!process.env['CI'],
  // In CI the HTML report goes into the failure artifact of the Windows job, in a folder of
  // its own, because `npm run e2e:beispiel` runs right after this suite.
  reporter: process.env['CI']
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/demo' }]]
    : [['list']],
  use: {
    // A trace of every failed test, for interaction and axe failures without a screenshot.
    trace: process.env['CI'] ? 'retain-on-failure' : 'off',
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    // Native date and time fields render in the browser language: on an en-US runner
    // 12/31/2026 and 03:30 AM instead of 31.12.2026 and 03:30 (the baselines).
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npx ng serve ui-demo --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env['CI'] && !EIGENER_PORT,
    timeout: 300_000,
  },
});
