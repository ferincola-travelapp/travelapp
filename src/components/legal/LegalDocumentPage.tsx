"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  FileText,
  Cookie,
  Trash2,
  Printer,
  Building2,
  Mail,
  Phone,
  MapPin,
  Scale,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  BUSINESS_UNIT_ORDER,
  BusinessUnitKey,
  COMPANY_LEGAL_INFO,
  LEGAL_UNITS,
} from "@/lib/legal-content";

interface LegalDocumentPageProps {
  docType: "privacidad" | "terminos";
  unitKey: BusinessUnitKey;
}

const CMS_DOC_MAP: Record<BusinessUnitKey, { collectionName: string; docId: string }> = {
  ecosistema: { collectionName: "cms", docId: "landing_ecosistema" },
  experience: { collectionName: "cms", docId: "landing_experience" },
  travelcab: { collectionName: "cms", docId: "landing_travelcab" },
  conductores: { collectionName: "cms", docId: "landing_travelcab" },
  rewards: { collectionName: "cms", docId: "landing_rewards" },
  afiliados: { collectionName: "cms_blocks", docId: "landing_afiliados" },
  lunaviajera: { collectionName: "cms", docId: "landing_lunaviajera" },
};

function RenderDynamicSeal({ content, alt }: { content?: string; alt: string }) {
  if (!content) return null;
  const trimmed = content.trim();
  if (!trimmed) return null;
  const isHtml =
    trimmed.startsWith("<") ||
    trimmed.includes("<a ") ||
    trimmed.includes("<img ") ||
    trimmed.includes("<script");
  const isImg =
    !isHtml &&
    (/^https?:\/\//i.test(trimmed) ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("data:image/"));

  if (isHtml) {
    return (
      <div
        title={alt}
        className="inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 p-2 [&_img]:max-h-12 [&_img]:w-auto [&_img]:object-contain"
        dangerouslySetInnerHTML={{ __html: trimmed }}
      />
    );
  }
  if (isImg) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2">
        <img src={trimmed} alt={alt} className="max-h-12 w-auto object-contain" />
      </div>
    );
  }
  return null;
}

export function LegalDocumentPage({ docType, unitKey }: LegalDocumentPageProps) {
  const unit = LEGAL_UNITS[unitKey];
  const sections =
    docType === "privacidad" ? unit.privacySections : unit.termsSections;
  const [seals, setSeals] = useState<{ arcaQr?: string; baseDatosSello?: string }>({});

  useEffect(() => {
    const refInfo = CMS_DOC_MAP[unitKey];
    const unsub = onSnapshot(
      doc(db, refInfo.collectionName, refInfo.docId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSeals({
            arcaQr: data?.sellosLegales?.arcaQr || "",
            baseDatosSello: data?.sellosLegales?.baseDatosSello || "",
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [unitKey]);

  const title =
    docType === "privacidad"
      ? `Política de Privacidad — ${unit.name}`
      : `Términos y Condiciones — ${unit.name}`;

  const summary =
    docType === "privacidad" ? unit.privacySummary : unit.termsSummary;

  const basePath = docType === "privacidad" ? "/privacidad" : "/terminos";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased">
      {/* Barra superior institucional */}
      <header className="sticky top-0 z-40 bg-[#0A2A5B] text-white border-b border-white/10 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href={unit.homeHref}
              className="inline-flex items-center gap-2 text-xs font-bold text-white/85 hover:text-white transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Volver a {unit.shortName}</span>
              <span className="sm:hidden">Volver</span>
            </Link>
            <span className="text-white/25">|</span>
            <Link href="/landing/ecosistema" className="flex items-center gap-2 shrink-0">
              <img
                src="/assets/travelapp_blanco.svg"
                alt="TravelApp S.A.S."
                className="h-6 w-auto object-contain"
              />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Imprimir / PDF</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Navegador de Documentos Legales */}
        <div className="flex flex-wrap items-center gap-2 mb-6 print:hidden">
          <Link
            href={`/privacidad/${unit.slug}`}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              docType === "privacidad"
                ? "bg-[#0A2A5B] text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:border-[#0A2A5B] hover:text-[#0A2A5B]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Política de Privacidad</span>
          </Link>

          <Link
            href={`/terminos/${unit.slug}`}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              docType === "terminos"
                ? "bg-[#0A2A5B] text-white shadow-sm"
                : "bg-white border border-slate-200 text-slate-600 hover:border-[#0A2A5B] hover:text-[#0A2A5B]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Términos y Condiciones</span>
          </Link>

          <Link
            href="/politica-de-cookies"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:border-[#0A2A5B] hover:text-[#0A2A5B] transition-all"
          >
            <Cookie className="w-3.5 h-3.5" />
            <span>Política de Cookies</span>
          </Link>

          <Link
            href="/eliminacion-de-datos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:border-red-600 hover:text-red-700 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminación de Cuenta y Datos</span>
          </Link>
        </div>

        {/* Selector de Unidades de Negocio */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 mb-8 print:hidden">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
            Unidades de Negocio — {COMPANY_LEGAL_INFO.razonSocial}
          </p>
          <div className="flex flex-wrap gap-2">
            {BUSINESS_UNIT_ORDER.map((key) => {
              const item = LEGAL_UNITS[key];
              const isActive = key === unitKey;
              return (
                <Link
                  key={key}
                  href={`${basePath}/${item.slug}`}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${
                    isActive
                      ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                  }`}
                >
                  {item.shortName}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Columna Lateral: Índice + Identificación Legal */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 print:hidden">
            {/* Ficha societaria */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#0A2A5B]">
                <Building2 className="w-4 h-4 shrink-0" />
                <h2 className="text-xs font-black uppercase tracking-wider">
                  Responsable Legal
                </h2>
              </div>
              <div className="space-y-2 text-xs text-slate-600">
                <p className="font-bold text-slate-900">
                  {COMPANY_LEGAL_INFO.razonSocial}
                </p>
                <p>
                  <span className="font-semibold text-slate-700">CUIT:</span>{" "}
                  {COMPANY_LEGAL_INFO.cuit}
                </p>
                <p className="flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{COMPANY_LEGAL_INFO.domicilioFiscal}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <a
                    href={`mailto:${COMPANY_LEGAL_INFO.emailOficial}`}
                    className="font-semibold text-[#0A2A5B] hover:underline"
                  >
                    {COMPANY_LEGAL_INFO.emailOficial}
                  </a>
                </p>
                <p className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{COMPANY_LEGAL_INFO.telefonoOficial}</span>
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                <p className="font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Responsable Registrado AAIP</span>
                </p>
                <p className="font-mono text-[10px] text-slate-600 break-all">
                  Legajo: {COMPANY_LEGAL_INFO.rnbdResponsableLegajo}
                </p>
              </div>
            </div>

            {/* Índice de cláusulas */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                Índice de Contenidos
              </h2>
              <nav className="space-y-1.5">
                {sections.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className="block text-xs font-semibold text-slate-600 hover:text-[#0A2A5B] py-1 transition-colors leading-snug"
                  >
                    {sec.title}
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Contenido Principal del Documento */}
          <article className="lg:col-span-8 space-y-6">
            {/* Encabezado */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-xs">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-white"
                  style={{ backgroundColor: unit.accentColor }}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{unit.name}</span>
                </span>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  Actualizado: {COMPANY_LEGAL_INFO.ultimaActualizacion}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-3">
                {title}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {summary}
              </p>

              <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>
                  <strong className="text-slate-700">Titular:</strong>{" "}
                  {COMPANY_LEGAL_INFO.razonSocial}
                </span>
                <span>
                  <strong className="text-slate-700">CUIT:</strong>{" "}
                  {COMPANY_LEGAL_INFO.cuit}
                </span>
                <span>
                  <strong className="text-slate-700">Dominio:</strong>{" "}
                  {unit.domain}
                </span>
              </div>
            </div>

            {/* Secciones legales */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-xs space-y-8">
              {sections.map((sec) => (
                <section
                  key={sec.id}
                  id={sec.id}
                  className="scroll-mt-24 space-y-3 pb-6 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    {sec.title}
                  </h2>
                  {sec.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-sm text-slate-700 leading-relaxed"
                    >
                      {p}
                    </p>
                  ))}
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-2 text-sm text-slate-700 leading-relaxed pt-1">
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {/* Bloque Obligatorio AAIP (Resolución 14/2018) */}
            <div className="bg-[#0A2A5B] text-white rounded-3xl p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>Aviso Legal Obligatorio — Ley N.º 25.326 &amp; Resolución AAIP N.º 14/2018</span>
              </div>
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                {COMPANY_LEGAL_INFO.aaipLeyendaAcceso}
              </p>
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                {COMPANY_LEGAL_INFO.aaipLeyendaOrganoControl}
              </p>
              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-xs text-white/75">
                <span>
                  Responsable de Bases de Datos:{" "}
                  <strong className="text-white">
                    {COMPANY_LEGAL_INFO.razonSocial}
                  </strong>{" "}
                  · Legajo AAIP{" "}
                  <strong className="font-mono text-white">
                    {COMPANY_LEGAL_INFO.rnbdResponsableLegajo}
                  </strong>
                </span>
                <a
                  href="https://www.argentina.gob.ar/aaip"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-amber-300 hover:underline"
                >
                  <span>argentina.gob.ar/aaip</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Sellos oficiales cargados desde CMS (si están activos) */}
            {(seals.arcaQr?.trim() || seals.baseDatosSello?.trim()) && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-wrap items-center gap-4">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Certificaciones Oficiales:
                </span>
                <RenderDynamicSeal content={seals.arcaQr} alt="ARCA Data Fiscal" />
                <RenderDynamicSeal
                  content={seals.baseDatosSello}
                  alt="Registro Nacional de Bases de Datos AAIP"
                />
              </div>
            )}
          </article>
        </div>
      </main>
    </div>
  );
}
