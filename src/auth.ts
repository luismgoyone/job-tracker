import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { isAllowedEmail } from "@/lib/allowed-email";

/** Google sign-in for exactly one account (ALLOWED_EMAIL). Everyone else is refused. */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/sign-in", error: "/sign-in" },
  callbacks: {
    signIn({ profile }) {
      return isAllowedEmail(profile?.email, profile?.email_verified);
    },
  },
});

/** A session only ever exists for a verified Google email, so this re-checks the address. */
export function isOwnerSession(email: unknown): boolean {
  return isAllowedEmail(email, true);
}
