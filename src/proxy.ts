import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { findApkBySlug } from "./app/descargas/apkConfig";
import {
  SESSION_COOKIE_NAME,
  STAFF_ROLES,
  verifySessionCookie,
} from "./lib/session-cookie";

/**
 * Rutas públicas exactas (evita fuga de prefijos en /rewards/* o /afiliados/*)
 */
const EXACT_PUBLIC_ROUTES = new Set([
  "/rewards",
  "/afiliados",
  "/canjes",
  "/pasajes",
  "/buses",
]);

/**
 * Rutas públicas que incluyen sub-rutas
 */
const PREFIX_PUBLIC_ROUTES = [
  "/login",
  "/admin/login",
  "/registro",
  "/ingresar",
  "/mi-perfil",
  "/mi-reserva",
  "/landing",
  "/blog",
  "/marketplace",
  "/politica-de-cookies",
  "/privacidad",
  "/terminos",
  "/eliminacion-de-datos",
  "/checkout",
  "/lunaviajera",
  "/descargas",
  "/descargar",
  "/apk",
];

const STATIC_EXT_RE = /\.(?:ico|png|jpg|jpeg|gif|svg|webp|css|js|map|woff2?|ttf|eot|json|xml|txt|mp3|wav)$/i;

const TRAVELCAB_TELON_ENABLED = process.env.TRAVELCAB_TELON_ENABLED !== "false";
const TRAVELCAB_PREVIEW_COOKIE = "tc_preview";
const TRAVELCAB_PREVIEW_KEY = process.env.TRAVELCAB_PREVIEW_KEY || "travelcab2026";
const TRAVELCAB_TELON_EXEMPT_PREFIXES = [
  "/_next",
  "/api",
  "/assets",
  "/public",
  "/admin/login",
  "/privacidad",
  "/terminos",
  "/eliminacion-de-datos",
  "/politica-de-cookies",
  "/pagar",
  "/recibo",
  "/imprimir",
  "/onboarding/supervisores",
];

const TRAVELCAB_TELON_NO_CACHE =
  "private, no-store, no-cache, max-age=0, must-revalidate";

// ─── TELONES DEL ECOSISTEMA (Lanzamiento 04/01/2027) ─────────────────────────
const ECOSYSTEM_TELON_ENABLED = process.env.ECOSYSTEM_TELON_ENABLED !== "false";
const TRAVELAPP_TELON_ENABLED =
  ECOSYSTEM_TELON_ENABLED && process.env.TRAVELAPP_TELON_ENABLED !== "false";
const EXPERIENCE_TELON_ENABLED =
  ECOSYSTEM_TELON_ENABLED && process.env.EXPERIENCE_TELON_ENABLED !== "false";
const REWARDS_TELON_ENABLED =
  ECOSYSTEM_TELON_ENABLED && process.env.REWARDS_TELON_ENABLED !== "false";
const AFILIADOS_TELON_ENABLED =
  ECOSYSTEM_TELON_ENABLED && process.env.AFILIADOS_TELON_ENABLED !== "false";

const ECOSYSTEM_PREVIEW_COOKIE = "ta_preview";
const ECOSYSTEM_PREVIEW_KEY = process.env.ECOSYSTEM_PREVIEW_KEY || "travelapp2027";

const DIRECT_SITE_TELON_PATHS = new Set([
  "/landing/ecosistema/telon",
  "/landing/experience/telon",
  "/landing/rewards/telon",
  "/landing/afiliados/telon",
]);

function handleEcosystemTelon(
  request: NextRequest,
  targetTelonPath: string,
  enabled: boolean
): NextResponse | null {
  if (!enabled) return null;

  const previewParam = request.nextUrl.searchParams.get("preview");
  if (
    previewParam === ECOSYSTEM_PREVIEW_KEY ||
    previewParam === TRAVELCAB_PREVIEW_KEY
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("preview");
    const res = NextResponse.redirect(redirectUrl);
    res.cookies.set(ECOSYSTEM_PREVIEW_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
      secure:
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https",
    });
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  if (
    request.nextUrl.searchParams.get("telon") === "1" ||
    previewParam === "off"
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("telon");
    redirectUrl.searchParams.delete("preview");
    const res = NextResponse.redirect(redirectUrl);
    res.cookies.delete(ECOSYSTEM_PREVIEW_COOKIE);
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  const hasPreviewCookie =
    request.cookies.get(ECOSYSTEM_PREVIEW_COOKIE)?.value === "1" ||
    request.cookies.get(TRAVELCAB_PREVIEW_COOKIE)?.value === "1";

  if (hasPreviewCookie) {
    return null;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-site-telon", "1");
  const res = NextResponse.rewrite(new URL(targetTelonPath, request.url), {
    request: { headers: requestHeaders },
  });
  res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
  return res;
}

function handleTravelCabTelon(
  request: NextRequest,
  pathname: string,
  checkExemptPaths: boolean
): NextResponse | null {
  if (!TRAVELCAB_TELON_ENABLED) return null;

  if (request.nextUrl.searchParams.get("preview") === TRAVELCAB_PREVIEW_KEY) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("preview");
    const res = NextResponse.redirect(redirectUrl);
    res.cookies.set(TRAVELCAB_PREVIEW_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
      secure:
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https",
    });
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  if (
    request.nextUrl.searchParams.get("telon") === "1" ||
    request.nextUrl.searchParams.get("preview") === "off"
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("telon");
    redirectUrl.searchParams.delete("preview");
    const res = NextResponse.redirect(redirectUrl);
    res.cookies.delete(TRAVELCAB_PREVIEW_COOKIE);
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  const hasPreviewCookie =
    request.cookies.get(TRAVELCAB_PREVIEW_COOKIE)?.value === "1";
  const bypassTelon = hasPreviewCookie;

  const isExemptPath =
    checkExemptPaths &&
    (STATIC_EXT_RE.test(pathname) ||
      TRAVELCAB_TELON_EXEMPT_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      ));

  if (!bypassTelon && !isExemptPath) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-travelcab-telon", "1");
    const res = NextResponse.rewrite(
      new URL("/landing/travelcab/telon", request.url),
      { request: { headers: requestHeaders } }
    );
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  return null;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostHeader = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const hostname = hostHeader.toLowerCase().split(":")[0];
  const cleanPath = pathname.replace(/\/$/, "");

  if (cleanPath === "/landing/preparate" || cleanPath === "/preparate") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (cleanPath === "/landing/travelcab/telon") {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-travelcab-telon", "1");
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  // Telones directos del ecosistema (/landing/{ecosistema|experience|rewards|afiliados}/telon)
  if (DIRECT_SITE_TELON_PATHS.has(cleanPath)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-site-telon", "1");
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    return res;
  }

  // Telón de lanzamiento en /landing/travelcab (en cualquier host, ej. travelapp.ar)
  if (cleanPath === "/landing/travelcab") {
    const telonRes = handleTravelCabTelon(request, pathname, false);
    if (telonRes) return telonRes;
  }

  // Telones directos en /landing/{ecosistema|experience|rewards|afiliados} en cualquier host
  if (cleanPath === "/landing/ecosistema") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/ecosistema/telon",
      TRAVELAPP_TELON_ENABLED
    );
    if (telonRes) return telonRes;
  }
  if (cleanPath === "/landing/experience" || cleanPath === "/landing/experience/marketplace") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/experience/telon",
      EXPERIENCE_TELON_ENABLED
    );
    if (telonRes) return telonRes;
  }
  if (cleanPath === "/landing/rewards" || cleanPath === "/landing/rewards/canjes") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/rewards/telon",
      REWARDS_TELON_ENABLED
    );
    if (telonRes) return telonRes;
  }
  if (cleanPath === "/landing/afiliados") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/afiliados/telon",
      AFILIADOS_TELON_ENABLED
    );
    if (telonRes) return telonRes;
  }

  // ─── 0. DIRECT APK DOWNLOAD SHORTLINKS (PASARELO Y CONDUCTOR ÚNICAMENTE) ───
  const apkShortMatch = cleanPath.match(/^\/(?:apk|descargar)\/([^/]+)$/i);
  if (apkShortMatch) {
    const slug = apkShortMatch[1].toLowerCase();
    if (slug === "supervisor" || slug === "flota" || slug === "guardia") {
      return new NextResponse("Not Found", { status: 404 });
    }
    const matchedApk = findApkBySlug(slug);
    if (matchedApk) {
      return NextResponse.redirect(matchedApk.url, 307);
    }
  }

  // ─── 1. DOMAIN-SPECIFIC REWRITES (TOP PRIORITY) ────────────────────────────
  if (hostname === "afiliados.travelapp.ar" || hostname.startsWith("afiliados.")) {
    if (cleanPath === "" || cleanPath === "/home") {
      const telonRes = handleEcosystemTelon(
        request,
        "/landing/afiliados/telon",
        AFILIADOS_TELON_ENABLED
      );
      if (telonRes) return telonRes;

      const res = NextResponse.rewrite(new URL("/landing/afiliados", request.url));
      if (AFILIADOS_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }
  }

  const isExperienceHost =
    hostname === "experience.travelapp.ar" || hostname.startsWith("experience.");
  if (isExperienceHost) {
    if (
      cleanPath === "" ||
      cleanPath === "/home" ||
      cleanPath === "/marketplace" ||
      cleanPath === "/marketplaces"
    ) {
      const telonRes = handleEcosystemTelon(
        request,
        "/landing/experience/telon",
        EXPERIENCE_TELON_ENABLED
      );
      if (telonRes) return telonRes;
    }
    if (cleanPath === "" || cleanPath === "/home") {
      const res = NextResponse.rewrite(new URL("/landing/experience", request.url));
      if (EXPERIENCE_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }
    if (cleanPath === "/marketplace" || cleanPath === "/marketplaces") {
      const res = NextResponse.rewrite(new URL("/landing/experience/marketplace", request.url));
      if (EXPERIENCE_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }
    if (cleanPath === "/buses" || cleanPath === "/pasajes") {
      const url = new URL("/buses", request.url);
      if (!url.searchParams.has("brand")) url.searchParams.set("brand", "experience");
      return NextResponse.rewrite(url);
    }
  }

  if (hostname === "rewards.travelapp.ar" || hostname.startsWith("rewards.")) {
    if (cleanPath === "" || cleanPath === "/home" || cleanPath === "/canjes") {
      const telonRes = handleEcosystemTelon(
        request,
        "/landing/rewards/telon",
        REWARDS_TELON_ENABLED
      );
      if (telonRes) return telonRes;
    }
    if (cleanPath === "" || cleanPath === "/home") {
      const res = NextResponse.rewrite(new URL("/landing/rewards", request.url));
      if (REWARDS_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }
  }

  const isTravelCabHost =
    hostname === "travelcab.ar" ||
    hostname === "www.travelcab.ar" ||
    hostname.startsWith("travelcab.");
  if (isTravelCabHost) {
    const telonRes = handleTravelCabTelon(request, pathname, true);
    if (telonRes) return telonRes;

    if (cleanPath === "" || cleanPath === "/home") {
      const res = NextResponse.rewrite(
        new URL("/landing/travelcab", request.url)
      );
      if (TRAVELCAB_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }
  }

  if (hostname === "lunaviajera.travelapp.ar" || hostname === "lunaviajera.ar" || hostname === "www.lunaviajera.ar" || hostname.startsWith("lunaviajera.")) {
    if (cleanPath === "" || cleanPath === "/home") {
      return NextResponse.rewrite(new URL("/landing/lunaviajera", request.url));
    }
    if (cleanPath === "/experiencias" || cleanPath === "/excursiones") {
      return NextResponse.rewrite(new URL("/landing/lunaviajera", request.url));
    }
    if (cleanPath === "/buses" || cleanPath === "/pasajes") {
      const url = new URL("/buses", request.url);
      if (!url.searchParams.has("brand")) url.searchParams.set("brand", "lunaviajera");
      return NextResponse.rewrite(url);
    }
  }

  // ─── 2. GLOBAL PUBLIC REWRITES ─────────────────────────────────────────────
  if (cleanPath === "/pasajes") {
    return NextResponse.rewrite(new URL("/buses", request.url));
  }
  if (cleanPath === "/lunaviajera") {
    return NextResponse.rewrite(new URL("/landing/lunaviajera", request.url));
  }
  if (cleanPath === "/canjes") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/rewards/telon",
      REWARDS_TELON_ENABLED
    );
    if (telonRes) return telonRes;
    const res = NextResponse.rewrite(new URL("/landing/rewards/canjes", request.url));
    if (REWARDS_TELON_ENABLED) {
      res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    }
    return res;
  }
  if (cleanPath === "/rewards") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/rewards/telon",
      REWARDS_TELON_ENABLED
    );
    if (telonRes) return telonRes;
    const res = NextResponse.rewrite(new URL("/landing/rewards", request.url));
    if (REWARDS_TELON_ENABLED) {
      res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    }
    return res;
  }
  if (cleanPath === "/afiliados") {
    const telonRes = handleEcosystemTelon(
      request,
      "/landing/afiliados/telon",
      AFILIADOS_TELON_ENABLED
    );
    if (telonRes) return telonRes;
    const res = NextResponse.rewrite(new URL("/landing/afiliados", request.url));
    if (AFILIADOS_TELON_ENABLED) {
      res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    }
    return res;
  }

  // ─── 3. INSTITUTIONAL ROOT REWRITE ─────────────────────────────────────────
  if (
    (hostname === "travelapp.ar" || hostname === "www.travelapp.ar") &&
    (cleanPath === "" ||
      cleanPath === "/home" ||
      cleanPath === "/experience" ||
      cleanPath === "/marketplace")
  ) {
    if (cleanPath === "/experience") {
      const telonRes = handleEcosystemTelon(
        request,
        "/landing/experience/telon",
        EXPERIENCE_TELON_ENABLED
      );
      if (telonRes) return telonRes;
      const res = NextResponse.rewrite(new URL("/landing/experience", request.url));
      if (EXPERIENCE_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }

    const telonRes = handleEcosystemTelon(
      request,
      "/landing/ecosistema/telon",
      TRAVELAPP_TELON_ENABLED
    );
    if (telonRes) return telonRes;

    if (cleanPath === "/marketplace") {
      const res = NextResponse.next();
      if (TRAVELAPP_TELON_ENABLED) {
        res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
      }
      return res;
    }

    const res = NextResponse.rewrite(new URL("/landing/ecosistema", request.url));
    if (TRAVELAPP_TELON_ENABLED) {
      res.headers.set("Cache-Control", TRAVELCAB_TELON_NO_CACHE);
    }
    return res;
  }

  // ─── 4. ALLOW PUBLIC ROUTES WITHOUT AUTH CHECK ─────────────────────────────
  if (cleanPath === "/onboarding/supervisores") {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.headers.set("Cache-Control", "private, no-store, no-cache, max-age=0, must-revalidate");
    return res;
  }

  const isExactPublic = EXACT_PUBLIC_ROUTES.has(cleanPath);
  const isPrefixPublic = PREFIX_PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  if (isExactPublic || isPrefixPublic) {
    return NextResponse.next();
  }

  // ─── 5. ALLOW NEXT.JS INTERNALS, API & STATIC ASSETS ───────────────────────
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/assets") ||
    pathname.startsWith("/public") ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // ─── 6. VERIFY SIGNED STAFF SESSION COOKIE ─────────────────────────────────
  const rawSession = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const parsedSession = verifySessionCookie(rawSession);
  if (!parsedSession || !STAFF_ROLES.has(parsedSession.role)) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ─── 7. AUTHENTICATED DOMAIN REWRITES ──────────────────────────────────────
  if ((hostname === "travelapp.ar" || hostname === "www.travelapp.ar") && pathname === "/admin") {
    return NextResponse.rewrite(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
