import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";

import { auth, isOwnerSession } from "@/auth";

/** Second layer behind proxy.ts: call at the top of every page and server action. */
export async function requireOwner(): Promise<{ email: string }> {
  // Private pages are always rendered per request; nothing here is prerendered or shared.
  await connection();
  const session = await auth();
  const email = session?.user?.email;
  if (!isOwnerSession(email)) redirect("/sign-in");
  return { email: email as string };
}
