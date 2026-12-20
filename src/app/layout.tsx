import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import "./globals.css";
import { MainLayout } from "@/components/layout/MainLayout";

const quicksand = { variable: "font-sans" };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0A2A5B",
};

export const metadata: Metadata = {
  title: "TravelApp Ecosystem",
  description: "Centro de Comando Global TravelApp",
  icons: {
    icon: "/assets/favicom.png",
    apple: "/assets/favicom.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const host = headersList.get("host") || "";
  const isTravelCabTelon = headersList.get("x-travelcab-telon") === "1";
  const isSiteTelon = headersList.get("x-site-telon") === "1";
  const isDashboard = host.includes("admin.") || host.includes("localhost") || host.includes("127.0.0.1");

  if (isTravelCabTelon) {
    return (
      <html lang="es" className="h-full antialiased font-sans">
        <body className="min-h-full bg-[#072655] overflow-hidden">
          {children}
        </body>
      </html>
    );
  }

  if (isSiteTelon) {
    return (
      <html lang="es" className="h-full antialiased font-sans">
        <head>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link
            href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap"
            rel="stylesheet"
          />
        </head>
        <body className="min-h-full bg-[#05183C] text-white font-sans overflow-x-hidden">
          {children}
        </body>
      </html>
    );
  }

  return (
    <html
      lang="es"
      className="h-full antialiased font-sans"
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <MainLayout isDashboard={isDashboard}>{children}</MainLayout>

        {/*
          ──────────────────────────────────────────────
          TRAVIS — ManyChat Webchat Widget
          Page ID: 4875357 (cuenta TravelApp)
          Cargado de forma diferida para no bloquear el render.
          Se activa en TODAS las rutas públicas automáticamente.
          Para desactivarlo en rutas específicas (ej. /login),
          el propio CSS lo oculta vía la clase .mcwidget-embed.
          ──────────────────────────────────────────────
        */}
        <Script
          src="//widget.manychat.com/4875357.js"
          strategy="afterInteractive"
          defer
        />
        <Script id="manychat-init" strategy="afterInteractive">
          {`window.mcAsyncInit = function () { ManyChat.init(); };`}
        </Script>
      </body>
    </html>
  );
}
