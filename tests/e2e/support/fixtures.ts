import { test as base, expect } from "@playwright/test";
import { encode } from "next-auth/jwt";

import { appUrl, E2E } from "./env";

const COOKIE = "authjs.session-token";

/** Mint a real Auth.js session cookie, the same one a Google sign-in would produce. */
async function sessionCookie(email: string) {
  const value = await encode({
    token: { name: email, email, sub: email },
    secret: E2E.authSecret,
    salt: COOKIE,
  });
  return { name: COOKIE, value, url: appUrl, httpOnly: true, sameSite: "Lax" as const };
}

export const test = base.extend<{ signInAs: (email?: string) => Promise<void> }>({
  signInAs: async ({ context }, use) => {
    await use(async (email = E2E.ownerEmail) => {
      await context.addCookies([await sessionCookie(email)]);
    });
  },
});

export { expect };
