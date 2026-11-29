import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { authSecret, readSession, SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Every route is private. The check here is the signature on the session
 * cookie, which is all the Edge runtime can do without a database — pages
 * then resolve the actual user. A forged or expired cookie never reaches a
 * page at all.
 *
 * Fails closed: with no AUTH_SECRET in production nobody gets in, rather
 * than everybody.
 */

const PUBLIC_PATHS = ["/login"];

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const secret = authSecret();
  const session = secret
    ? await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret)
    : null;

  if (session) return NextResponse.next();

  const login = new URL("/login", request.url);
  // Come back to where they were trying to go, once they are in.
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  const response = NextResponse.redirect(login);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  // Everything except Next's own assets and the favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|webp|ico)$).*)"],
};
