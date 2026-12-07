import { NextResponse } from "next/server";

import { auth, isOwnerSession } from "@/auth";

/**
 * Every page is private. Visitors without the owner's session are sent to /sign-in before
 * anything renders. Pages and server actions also call requireOwner() as a second layer.
 */
export const proxy = auth((request) => {
  if (isOwnerSession(request.auth?.user?.email)) return;
  const signInUrl = new URL("/sign-in", request.nextUrl.origin);
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/") signInUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
  return NextResponse.redirect(signInUrl);
});

export const config = {
  // Everything except sign-in, Auth.js routes, Next internals and static files.
  matcher: [
    "/((?!sign-in|api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)",
  ],
};
