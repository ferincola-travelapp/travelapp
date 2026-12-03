import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  Smartphone,
  Car,
  ShieldCheck,
  Download,
  CheckCircle2,
  UserCheck,
  ArrowLeft,
  ChevronDown,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { findApkBySlug } from '../apkConfig';
import { InstallGuideMockups } from '../InstallGuideMockups';
import { ShareLandingBar } from '../ShareLandingBar';
import AutoDownloadTrigger from './AutoDownloadTrigger';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ app: string }>;
}): Promise<Metadata> {
  const { app } = await params;
  const apk = findApkBySlug(app);

  if (!apk) {
    return {
      title: 'Descargas Oficiales — TravelApp & TravelCab',
    };
  }

  const canonicalUrl = `https://www.travelapp.ar${apk.landingPath}`;

  return {
    title: `${apk.name} — Descarga Oficial Android (.APK)`,
    description: apk.subtitle,
    openGraph: {
      title: `📲 ${apk.name} — Descarga Directa Android`,
      description: apk.subtitle,
      url: canonicalUrl,
      siteName: 'TravelApp & TravelCab',
      type: 'website',
      locale: 'es_AR',
      images: [
        {
          url: '/assets/travelcab_ecosistema.png',
          width: 1200,
          height: 630,
          alt: `${apk.name} — Descarga Oficial Android`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `📲 ${apk.name} — Descarga Oficial`,
      description: apk.subtitle,
      images: ['/assets/travelcab_ecosistema.png'],
    },
  };
}

function getIconComponent(iconName: 'smartphone' | 'car' | 'shield') {
  if (iconName === 'car') return Car;
  if (iconName === 'shield') return ShieldCheck;
  return Smartphone;
}

export default async function SingleApkDownloadPage({
  params,
  searchParams,
}: {
  params: Promise<{ app: string }>;
  searchParams?: Promise<{ ref?: string; supervisor?: string; auto?: string }>;
}) {
  const { app } = await params;
  const apk = findApkBySlug(app);

  if (!apk) {
    notFound();
  }

  const resolvedSearch = searchParams ? await searchParams : {};
  const supervisorCode = resolvedSearch.ref || resolvedSearch.supervisor;
  const shouldAutoDownload = resolvedSearch.auto === '1';
  const Icon = getIconComponent(apk.iconName);

  const baseShareUrl = `https://www.travelapp.ar${apk.landingPath}${
    supervisorCode ? `?ref=${encodeURIComponent(supervisorCode)}` : ''
  }`;
  const shareMessage = supervisorCode
    ? `${apk.shareText.replace(`https://www.travelapp.ar${apk.landingPath}`, baseShareUrl)} (Código Supervisor: ${supervisorCode})`
    : apk.shareText;

  return (
    <div className="min-h-screen bg-slate-50 text-[#0a2a5b] font-sans flex flex-col justify-between selection:bg-[#ff5a19]/20 selection:text-[#0a2a5b] overflow-x-hidden">
      {/* HEADER INSTITUCIONAL */}
      <header className="sticky top-0 z-50 w-full bg-[#0a2a5b]/95 backdrop-blur-md text-white border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <Link
            href="/descargas"
            className="flex items-center gap-2 shrink-0 focus:outline-none group"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/travelcab_blanco.svg"
              alt="TravelApp & TravelCab"
              className="h-8 sm:h-9 w-auto object-contain transition-opacity group-hover:opacity-90"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-[13px] text-white/85">
            <a href="#beneficios" className="hover:text-white transition-colors">
              Beneficios
            </a>
            <a href="#guia-instalacion" className="hover:text-white transition-colors">
              Cómo Instalar
            </a>
            <Link href="/descargas" className="hover:text-white transition-colors">
              Todas las Apps
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="https://wa.me/5493814188106"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-bold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Soporte WhatsApp</span>
              <span className="sm:hidden">Ayuda</span>
            </a>
            <Link
              href="/descargas"
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ecosistema</span>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO PROMOCIONAL DEDICADO */}
      <section className="relative bg-[#0a2a5b] text-white overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/travelcab-descargas-hero.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0a2a5b]/75 via-[#0a2a5b]/70 to-[#0a2a5b]/95" />

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-20 sm:pt-14 sm:pb-24 text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] sm:text-xs font-bold text-white tracking-wide uppercase backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-[#ff5a19]" />
            {apk.badge} • {apk.version}
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            {apk.headline}
            <span className="text-[#ff5a19]">{apk.headlineAccent}</span>
          </h1>

          <p className="text-slate-200 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            {apk.subtitle}
          </p>

          <div className="pt-2">
            <ShareLandingBar shareUrl={baseShareUrl} whatsappText={shareMessage} />
          </div>
        </div>
      </section>

      <main className="relative z-20 max-w-5xl mx-auto w-full px-4 sm:px-6 -mt-12 sm:-mt-14 pb-16 flex-1">
        {/* Banner de Invitación de Supervisor si viene ?ref= */}
        {supervisorCode && (
          <div className="mb-6 max-w-2xl mx-auto bg-white border-2 border-[#ff5a19] rounded-xl p-5 shadow-xl shadow-slate-200/80">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
              <div className="p-3 rounded-lg bg-[#ff5a19]/10 border border-[#ff5a19]/25 text-[#ff5a19] shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div className="flex-1 space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ff5a19]/10 text-[#ff5a19] font-bold text-[11px] uppercase tracking-wider">
                  Invitación Oficial de Flota
                </span>
                <h2 className="text-base sm:text-lg font-bold text-[#0a2a5b]">
                  Código de Supervisor:{' '}
                  <span className="text-[#ff5a19] font-mono px-2 py-0.5 bg-slate-100 rounded-lg border border-slate-200">
                    {supervisorCode}
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Al abrir la aplicación, ingresá este código durante tu alta para quedar vinculado a tu equipo desde el primer viaje.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tarjeta Principal de Descarga Directa */}
        <section aria-label="Descarga directa APK" className="max-w-2xl mx-auto mb-12">
          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-2xl shadow-slate-200/80 border border-slate-200/90">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3.5">
                <div className={`p-3.5 rounded-xl border ${apk.iconBg}`}>
                  <Icon className={`w-7 h-7 ${apk.iconColor}`} />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#0a2a5b]">{apk.name}</h2>
                  <p className="text-xs text-slate-500 font-medium">Instalador Oficial Android (.APK)</p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                {apk.version}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs text-slate-600 py-3 px-3 rounded-xl bg-slate-50 border border-slate-200/80 mb-6">
              <div>
                <span className="block text-[10px] uppercase text-slate-400 font-bold">Archivo</span>
                <strong className="text-[#0a2a5b] font-mono text-[11px] break-all">{apk.fileName}</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-slate-400 font-bold">Plataforma</span>
                <strong className="text-[#0a2a5b]">Android 8+</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-slate-400 font-bold">Instalación</span>
                <strong className="text-emerald-700">Directa 1 clic</strong>
              </div>
            </div>

            <a
              href={apk.url}
              download={apk.fileName}
              className={`w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl font-extrabold text-base sm:text-lg text-white bg-gradient-to-r ${apk.btnGradient} transition-all duration-200 shadow-lg active:scale-[0.98]`}
            >
              <Download className="w-5 h-5" />
              {apk.ctaLabel}
            </a>

            {shouldAutoDownload && (
              <AutoDownloadTrigger url={apk.url} fileName={apk.fileName} />
            )}

            <div className="mt-5 text-center">
              <a
                href="#guia-instalacion"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0a2a5b] hover:text-[#ff5a19] transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 text-[#ff5a19]" />
                ¿Primera vez instalando un APK? Mirá los 3 pasos abajo
                <ChevronDown className="w-4 h-4 animate-bounce" />
              </a>
            </div>
          </div>
        </section>

        {/* Grid de Beneficios según Audiencia */}
        <section id="beneficios" className="mb-14 scroll-mt-20">
          <div className="text-center mb-7">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${apk.accentBg} ${apk.accentText} ${apk.accentBorder}`}>
              Por qué usar {apk.name}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0a2a5b] mt-2">
              Diseñada para tu operación real
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {apk.highlights.map((item, idx) => (
              <div
                key={item.title}
                className="bg-white rounded-xl p-5 border border-slate-200/90 shadow-md shadow-slate-200/50 flex items-start gap-3.5"
              >
                <span className="w-7 h-7 rounded-full bg-[#0a2a5b] text-white text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0a2a5b]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Guía Visual de Instalación Android */}
        <InstallGuideMockups />

        {/* Enlaces a las otras landings del ecosistema */}
        <section className="mt-14 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 text-center space-y-3 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            ¿Buscás otro perfil del ecosistema?
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/descargas/clientes"
              className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${
                apk.id === 'clientes'
                  ? 'bg-[#0a2a5b] text-white border-[#0a2a5b]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              📱 App Clientes
            </Link>
            <Link
              href="/descargas/conductores"
              className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${
                apk.id === 'conductores'
                  ? 'bg-[#ff5a19] text-white border-[#ff5a19]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              🚕 App Conductores
            </Link>
            <Link
              href="/descargas/supervisores"
              className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${
                apk.id === 'supervisores'
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              🛡️ App Supervisores
            </Link>
          </div>
        </section>
      </main>

      <footer className="bg-[#0a2a5b] text-white/80 py-6 px-4 text-center text-xs border-t border-white/10">
        TravelApp & TravelCab &copy; {new Date().getFullYear()} — Descargas Oficiales •{' '}
        <span className="text-white font-semibold">travelapp.ar{apk.landingPath}</span>
      </footer>
    </div>
  );
}
