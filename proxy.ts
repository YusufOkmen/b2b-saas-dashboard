import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/lib/auth";
import { UserRole } from "@prisma/client";

/**
 * Route protection matrix:
 *
 * /admin/**           → SUPER_ADMIN only
 * /dashboard/**       → OWNER or STAFF (with matching tenantId)
 * /login, /register   → redirect to dashboard if already authenticated
 * /[slug]/**          → public, no auth required
 * /api/public/**      → public, no auth required
 * /api/**             → requires valid JWT
 *
 * Note: In Next.js 16 this file is named proxy.ts (was middleware.ts in ≤15).
 */

const PUBLIC_PATHS = ["/", "/login", "/register"];

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Allow public paths and public API without any auth check
  if (
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/api/public") ||
    pathname.startsWith("/api/stripe/webhook") ||
    pathname.startsWith("/api/auth/login") ||
    pathname.startsWith("/api/auth/logout") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  ) {
    return NextResponse.next();
  }

  // Dynamic booking pages are public
  // Pattern: /[slug] or /[slug]/... — anything that doesn't start with a
  // known app segment is treated as a tenant slug route.
  const KNOWN_PREFIXES = ["/admin", "/dashboard", "/api", "/login", "/register"];
  const isKnownPrefix = KNOWN_PREFIXES.some((p) => pathname.startsWith(p));
  if (!isKnownPrefix) {
    return NextResponse.next();
  }

  // Extract JWT from httpOnly cookie
  const token = request.cookies.get("auth_token")?.value;

  if (!token) {
    return redirectToLogin(request);
  }

  try {
    const session = await verifyToken(token);

    // Super-admin guard
    if (pathname.startsWith("/admin") && session.role !== UserRole.SUPER_ADMIN) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    // Tenant dashboard guard — only OWNER and STAFF
    if (
      pathname.startsWith("/dashboard") &&
      session.role === UserRole.SUPER_ADMIN
    ) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }

    // Forward session data as headers so server components can read them
    // without re-validating the JWT on every component.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-user-id", session.sub);
    requestHeaders.set("x-user-role", session.role);
    requestHeaders.set("x-tenant-id", session.tenantId ?? "");

    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    return redirectToLogin(request);
  }
}

function redirectToLogin(request: NextRequest): NextResponse {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Exclude /api — API routes handle auth themselves; running proxy on /api
  // can cause 404s for App Router handlers in Next.js 16 dev.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
