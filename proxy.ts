import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_ROUTES = new Set(["/", "/login", "/opengraph-image", "/manifest.webmanifest"]);
const PUBLIC_API_PREFIXES = ["/api/auth", "/api/hooks", "/api/cron"];

const SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.has(pathname);
}

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

// Sign-in cookies belong to one host, and GitHub always returns to
// BETTER_AUTH_URL, so pages opened on another Vercel address move there first.
function canonicalRedirect(request: NextRequest): URL | null {
  const appUrl = process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_ENV !== "production" || !appUrl) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  const { pathname, search } = request.nextUrl;
  // Cron and webhook callers may not follow redirects.
  if (pathname.startsWith("/api/")) return null;

  const target = new URL(appUrl);
  if (request.headers.get("host") === target.host) return null;
  target.pathname = pathname;
  target.search = search;
  return target;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const canonical = canonicalRedirect(request);
  if (canonical) {
    return applySecurityHeaders(NextResponse.redirect(canonical));
  }

  if (isPublicApi(pathname)) {
    return applySecurityHeaders(NextResponse.next());
  }

  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie && !isPublicRoute(pathname)) {
    if (pathname.startsWith("/api/")) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      );
    }

    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/" && pathname.startsWith("/") && !pathname.startsWith("//")) {
      loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    }
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
