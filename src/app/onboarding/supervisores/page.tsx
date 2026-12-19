import React from 'react';
import type { Metadata } from 'next';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { SupervisorPrivateOnboardingForm } from './SupervisorPrivateOnboardingForm';

export const metadata: Metadata = {
  title: 'Onboarding de Supervisores — Acceso Privado | TravelApp',
  description:
    'Formulario privado por invitación para solicitar autorización como Supervisor en TravelApp.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      'max-snippet': 0,
    },
  },
};

export default function SupervisorPrivateOnboardingPage() {
  return (
    <div className="relative min-h-screen bg-[#071C3D] flex flex-col items-center justify-center px-4 py-8 sm:p-6 overflow-x-hidden w-full font-sans">
      <style>{'.mcwidget-embed, [id^="mc-widget"] { display: none !important; }'}</style>

      {/* Fondo institucional */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(10,42,91,0.95)_0%,_#071C3D_55%,_#040E1F_100%)]" />
      <div className="pointer-events-none fixed -top-28 -right-28 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
      <div className="pointer-events-none fixed -bottom-28 -left-28 w-96 h-96 bg-[#ff5a19]/10 rounded-full blur-3xl" />

      <main className="relative z-10 w-full max-w-lg space-y-5">
        {/* Identidad y badge privado (sin enlaces públicos) */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex items-center justify-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/travelapp_blanco.svg"
              alt="TravelApp"
              className="h-8 sm:h-9 w-auto object-contain"
            />
            <span className="h-6 w-px bg-white/25" aria-hidden="true" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/travelcab_blanco.svg"
              alt="TravelCab"
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200 backdrop-blur-sm">
            <LockKeyhole className="w-3.5 h-3.5 text-amber-300" />
            Acceso Privado por Invitación
          </span>
        </div>

        {/* Tarjeta principal del formulario */}
        <div className="bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-6">
          <div className="flex items-start gap-3.5 border-b border-slate-100 pb-4">
            <div className="p-2.5 rounded-xl bg-[#0a2a5b]/5 border border-[#0a2a5b]/15 text-[#0a2a5b] shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#0a2a5b] leading-tight">
                Alta de Supervisor
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                Completá tus datos para enviar tu solicitud a RRHH y quedar autorizado.
              </p>
            </div>
          </div>

          <SupervisorPrivateOnboardingForm />
        </div>

        <p className="text-center text-[11px] text-slate-400">
          TravelApp &middot; Enlace confidencial de onboarding interno
        </p>
      </main>
    </div>
  );
}
