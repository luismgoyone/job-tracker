import { defineConfig, devices } from "@playwright/test";

import { appUrl, E2E, mockSheetsUrl } from "./tests/e2e/support/env";

/** The app under test talks only to the mock Sheets server, never to Google. */
const appEnv = {
  PORT: String(E2E.appPort),
  AUTH_SECRET: E2E.authSecret,
  AUTH_TRUST_HOST: "true",
  AUTH_GOOGLE_ID: "e2e",
  AUTH_GOOGLE_SECRET: "e2e",
  ALLOWED_EMAIL: E2E.ownerEmail,
  SHEETS_API_URL: mockSheetsUrl,
  GOOGLE_SHEET_ID: "e2e-sheet",
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "e2e@example.com",
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: "e2e",
};

export default defineConfig({
  testDir: "./tests/e2e",
  // Tests share one mock Sheet, so they run one at a time.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["html", { open: "never" }], ["github"]] : "list",
  use: {
    baseURL: appUrl,
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node tests/support/mock-sheets.mts",
      url: `${mockSheetsUrl}/health`,
      env: { MOCK_SHEETS_PORT: String(E2E.mockSheetsPort) },
      reuseExistingServer: false,
    },
    {
      // CI runs the production build; locally the dev server is faster.
      command: process.env.CI
        ? `pnpm start --port ${E2E.appPort}`
        : `pnpm dev --port ${E2E.appPort}`,
      url: `${appUrl}/sign-in`,
      env: appEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
