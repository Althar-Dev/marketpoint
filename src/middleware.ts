import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Global API Security Middleware (Tokopedia / Enterprise-style)
 * Protects all /api routes from direct browser address-bar exploration:
 * 1. Blocks direct address bar navigation (Sec-Fetch-Mode: navigate / text/html).
 *    Redirects visitors immediately to the website homepage instead of dumping raw JSON.
 * 2. Allows internal application client fetch requests (SPA / Next.js data fetching).
 * 3. Bypasses external server-to-server webhooks (e.g. /api/webhooks/*, /api/mail/inbound).
 * 4. Adds enterprise security headers (nosniff, DENY framing, no-store).
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Only intercept API endpoints
  if (pathname.startsWith("/api")) {
    // Exempt external webhooks and server-to-server integrations
    if (
      pathname.startsWith("/api/webhooks") ||
      pathname.startsWith("/api/mail/inbound") ||
      pathname.startsWith("/api/wa-bot/otp")
    ) {
      return NextResponse.next();
    }

    const secFetchMode = req.headers.get("sec-fetch-mode");
    const secFetchDest = req.headers.get("sec-fetch-dest");
    const acceptHeader = req.headers.get("accept") || "";

    // Detect if the user opened this API route directly in the browser address bar
    const isDirectBrowserNavigation =
      secFetchMode === "navigate" ||
      secFetchDest === "document" ||
      (acceptHeader.includes("text/html") && !acceptHeader.includes("application/json"));

    if (isDirectBrowserNavigation) {
      // Tokopedia pattern: Never display raw JSON when an API URL is typed into the browser.
      // Redirect seamlessly to the main store front or home page.
      const homeUrl = new URL("/", req.url);
      return NextResponse.redirect(homeUrl, 307);
    }

    // Attach protective security headers to all valid API responses
    const response = NextResponse.next();
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

    return response;
  }

  // Global security headers for all web pages
  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|assets/).*)",
  ],
};

