"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { TopNavbar } from "./TopNavbar";
import { Sidebar } from "./Sidebar";
import { AuthProvider } from "@/contexts/AuthContext";
import { RouteDeviationAlertBanner } from "@/components/safety/RouteDeviationAlertBanner";

/**
 * Routes that should render WITHOUT the chrome (navbar + sidebar).
 * Add any future public/standalone pages here.
 */
const SHELL_FREE_ROUTES = ["/login", "/admin/login"];

function AppShell({ 
  children, 
  isDashboard 
}: { 
  children: React.ReactNode; 
  isDashboard: boolean;
}) {
  const pathname = usePathname();
  const [isLandingHost, setIsLandingHost] = React.useState(!isDashboard);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const host = window.location.hostname;
      // El host pertenece al dashboard si contiene admin., localhost o 127.0.0.1
      const isDashboardHost = host.includes("admin.") || host.includes("localhost") || host.includes("127.0.0.1");
      setIsLandingHost(!isDashboardHost);
    }
  }, []);

  const hideShell =
    isLandingHost ||
    pathname === "/" ||
    pathname === "/vision-general" ||
    pathname.startsWith("/vision-general/") ||
    pathname === "/audit" ||
    pathname.startsWith("/audit/") ||
    pathname === "/hr" ||
    pathname.startsWith("/hr/") ||
    pathname === "/travelcab" ||
    pathname.startsWith("/travelcab/") ||
    pathname === "/travelapp" ||
    pathname.startsWith("/travelapp/") ||
    pathname === "/cms" ||
    pathname.startsWith("/cms/") ||
    pathname === "/crm" ||
    pathname.startsWith("/crm/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/admin/login" ||
    pathname.startsWith("/admin/login/") ||
    pathname === "/registro" ||
    pathname.startsWith("/registro/") ||
    pathname === "/ingresar" ||
    pathname.startsWith("/ingresar/") ||
    pathname === "/mi-perfil" ||
    pathname.startsWith("/mi-perfil/") ||
    pathname === "/mi-reserva" ||
    pathname.startsWith("/mi-reserva/") ||
    pathname === "/marketplace" ||
    pathname.startsWith("/marketplace/") ||
    pathname === "/afiliados" ||
    pathname.startsWith("/afiliados/") ||
    pathname.startsWith("/checkout/") ||
    pathname === "/landing" ||
    pathname.startsWith("/landing/") ||
    pathname === "/blog" ||
    pathname.startsWith("/blog/") ||
    pathname === "/buses" ||
    pathname.startsWith("/buses/") ||
    pathname === "/pasajes" ||
    pathname.startsWith("/pasajes/") ||
    pathname === "/lunaviajera" ||
    pathname.startsWith("/lunaviajera/") ||
    pathname === "/descargas" ||
    pathname.startsWith("/descargas/") ||
    pathname === "/onboarding/supervisores" ||
    pathname.startsWith("/onboarding/") ||
    pathname === "/politica-de-cookies" ||
    pathname.startsWith("/politica-de-cookies") ||
    pathname === "/privacidad" ||
    pathname.startsWith("/privacidad/") ||
    pathname === "/terminos" ||
    pathname.startsWith("/terminos/") ||
    pathname === "/eliminacion-de-datos" ||
    pathname.startsWith("/eliminacion-de-datos/") ||
    pathname.startsWith("/imprimir/") ||
    pathname.startsWith("/recibo/") ||
    pathname.startsWith("/pagar/");

  if (hideShell) {
    // Login (and other standalone pages) render without any chrome
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-tech-blue print:bg-white">
      <div className="print:hidden">
        <RouteDeviationAlertBanner />
        <TopNavbar />
      </div>
      <div className="flex flex-1 overflow-hidden print:overflow-visible">
        <div className="print:hidden flex">
          <Sidebar />
        </div>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 print:overflow-visible print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}

export const MainLayout = ({ 
  children, 
  isDashboard = true 
}: { 
  children: React.ReactNode; 
  isDashboard?: boolean;
}) => {
  return (
    <AuthProvider>
      <AppShell isDashboard={isDashboard}>{children}</AppShell>
    </AuthProvider>
  );
};
