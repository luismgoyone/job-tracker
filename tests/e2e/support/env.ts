/** Fixed values shared by the Playwright config and tests. */
export const E2E = {
  appPort: Number(process.env.PORT ?? 3200),
  mockSheetsPort: 4020,
  authSecret: "e2e-only-secret-not-used-anywhere-else-0123456789",
  ownerEmail: "owner@example.com",
} as const;

export const appUrl = `http://localhost:${E2E.appPort}`;
export const mockSheetsUrl = `http://localhost:${E2E.mockSheetsPort}`;
