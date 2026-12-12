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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hostHeader = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const hostname = hostHeader.toLowerCase().split(":")[0];
  const cleanPath = pathname.replace(/\/$/, "");

  if (cleanPath === "/landing/preparate" || cleanPath === "/preparate") {
    return NextResponse.redirect(new URL("/", request.url));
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
      return NextResponse.rewrite(new URL("/landing/afiliados", request.url));
    }
  }

  const isExperienceHost =
    hostname === "experience.travelapp.ar" || hostname.startsWith("experience.");
  if (isExperienceHost) {
    if (cleanPath === "" || cleanPath === "/home") {
      return NextResponse.rewrite(new URL("/landing/experience", request.url));
    }
    if (cleanPath === "/marketplace" || cleanPath === "/marketplaces") {
      return NextResponse.rewrite(new URL("/landing/experience/marketplace", request.url));
    }
    if (cleanPath === "/buses" || cleanPath === "/pasajes") {
      const url = new URL("/buses", request.url);
      if (!url.searchParams.has("brand")) url.searchParams.set("brand", "experience");
      return NextResponse.rewrite(url);
    }
  }

  if (hostname === "rewards.travelapp.ar" || hostname.startsWith("rewards.")) {
    if (cleanPath === "" || cleanPath === "/home") {
      return NextResponse.rewrite(new URL("/landing/rewards", request.url));
    }
  }

  if (hostname === "travelcab.ar" || hostname === "www.travelcab.ar" || hostname.startsWith("travelcab.")) {
    if (cleanPath === "" || cleanPath === "/home") {
      return NextResponse.rewrite(new URL("/landing/travelcab", request.url));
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
    return NextResponse.rewrite(new URL("/landing/rewards/canjes", request.url));
  }
  if (cleanPath === "/rewards") {
    return NextResponse.rewrite(new URL("/landing/rewards", request.url));
  }
  if (cleanPath === "/afiliados") {
    return NextResponse.rewrite(new URL("/landing/afiliados", request.url));
  }

  // ─── 3. INSTITUTIONAL ROOT REWRITE ─────────────────────────────────────────
  if (
    (hostname === "travelapp.ar" || hostname === "www.travelapp.ar") &&
    (cleanPath === "" || cleanPath === "/home" || cleanPath === "/experience")
  ) {
    if (cleanPath === "/experience") {
      return NextResponse.rewrite(new URL("/landing/experience", request.url));
    }
    return NextResponse.rewrite(new URL("/landing/ecosistema", request.url));
  }

  // ─── 4. ALLOW PUBLIC ROUTES WITHOUT AUTH CHECK ─────────────────────────────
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
