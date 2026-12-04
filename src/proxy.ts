import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth/config";
import { buildContentSecurityPolicy } from "@/lib/security/csp";

const { auth } = NextAuth(authConfig);

// /api/media checks access itself: login-page slides are public, the rest need a session.
// /c is the public business card (CdM Cards); /api/wallet/apple/v1 is called by
// iPhones, which authenticate with the pass token, not a session.
const PUBLIC_PATHS = ["/login", "/api/media", "/c", "/api/wallet/apple/v1"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

/**
 * 1. Per-request nonce + Content-Security-Policy (Next applies the nonce to its
 *    own scripts when it finds the policy on the request headers).
 * 2. Optimistic session check: anonymous visitors go to the login page. Real
 *    authorisation happens in the Data Access Layer, never here. Signed-in users
 *    are *not* bounced away from /login here: a cookie can belong to a revoked or
 *    deactivated session, which only the DAL can tell — the login page does it.
 */
export const proxy = auth((request) => {
  const { pathname, search } = request.nextUrl;
  const isLoggedIn = Boolean(request.auth?.user);

  if (!isLoggedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL("/login", request.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = buildContentSecurityPolicy(nonce, process.env.NODE_ENV !== "production");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
});

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
  ],
};
