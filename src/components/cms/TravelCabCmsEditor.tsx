"use client";

import React from "react";
import {
  Building2,
  Eye,
  Layout,
  Link2,
  Navigation,
  Plus,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DEFAULT_TRAVELCAB_CMS } from "@/lib/travelcab-cms-defaults";

interface EditorProps {
  data: any;
  setData: React.Dispatch<React.SetStateAction<any>>;
  updateField: (section: string, field: string, value: any) => void;
}

function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 cursor-pointer hover:border-slate-300 transition-colors">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-800 leading-tight">{label}</p>
        {description && (
          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{description}</p>
        )}
      </div>
      <div className="relative inline-flex items-center shrink-0">
        <input
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="w-10 h-5.5 bg-slate-300 rounded-full peer peer-checked:bg-[#0a2a5b] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:after:translate-x-[18px]" />
      </div>
    </label>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-slate-600 mb-1">
        {label}
      </label>
      <input
        type="text"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 bg-white focus:border-[#0a2a5b] focus:outline-none"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-slate-600 mb-1">
        {label}
      </label>
      <textarea
        rows={rows}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 bg-white focus:border-[#0a2a5b] focus:outline-none"
      />
    </div>
  );
}

/**
 * TAB 0: HEADER, BOTONES (HABILITAR/DESHABILITAR), SECCIONES & NOSOTROS
 */
export function TravelCabHeaderSectionsEditor({
  data,
  updateField,
}: EditorProps) {
  const header = { ...DEFAULT_TRAVELCAB_CMS.header, ...(data?.header || {}) };
  const sections = { ...DEFAULT_TRAVELCAB_CMS.sections, ...(data?.sections || {}) };
  const nosotros = { ...DEFAULT_TRAVELCAB_CMS.nosotros, ...(data?.nosotros || {}) };

  return (
    <div className="space-y-8">
      {/* Banner Acceso sin Telón */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-[#0a2a5b]">
            Control Total de TravelCab (Header, Botones, Secciones y Footer)
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Todos los cambios que guardes aquí se reflejan en tiempo real en la landing de TravelCab. Para ver la web real sin el telón usá{" "}
            <code className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-[#0a2a5b] font-bold">
              https://travelcab.ar?preview=travelcab2026
            </code>{" "}
            o el botón <strong>Vista Previa</strong> de arriba.
          </p>
        </div>
        <a
          href="/landing/travelcab?preview=travelcab2026"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#0a2a5b] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#071f45] transition"
        >
          <Eye className="h-3.5 w-3.5" />
          Ver TravelCab sin Telón
        </a>
      </div>

      {/* 1. LOGO HEADER */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2">
          <Layout className="h-4 w-4 text-[#0a2a5b]" />
          <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
            Header · Logo y Marca
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FieldInput
            label="URL del Logo Header"
            value={header.logoUrl}
            onChange={(val) => updateField("header", "logoUrl", val)}
            placeholder="/assets/travelcab_blanco.svg"
          />
          <FieldInput
            label="Texto Alternativo (Alt)"
            value={header.logoAlt}
            onChange={(val) => updateField("header", "logoAlt", val)}
            placeholder="TravelCab"
          />
          <FieldInput
            label="Enlace al hacer clic en el Logo"
            value={header.logoHref}
            onChange={(val) => updateField("header", "logoHref", val)}
            placeholder="/landing/travelcab"
          />
        </div>
      </div>

      {/* 2. MENÚ DE NAVEGACIÓN HEADER */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-[#0a2a5b]" />
          <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
            Header · Menú Principal (Habilitar / Deshabilitar y Renombrar)
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Activá o desactivá cada ítem del menú superior (aplica en Desktop y Menú Móvil) y personalizá su texto o enlace.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Botón: Nosotros (Visión, Misión y Valores)"
              checked={header.showNosotros !== false}
              onChange={(v) => updateField("header", "showNosotros", v)}
            />
            <FieldInput
              label="Texto Desktop"
              value={header.nosotrosLabel}
              onChange={(v) => updateField("header", "nosotrosLabel", v)}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Botón: Usuarios (Vista Pasajeros)"
              checked={header.showUsuarios !== false}
              onChange={(v) => updateField("header", "showUsuarios", v)}
            />
            <FieldInput
              label="Texto del Botón"
              value={header.usuariosLabel}
              onChange={(v) => updateField("header", "usuariosLabel", v)}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Botón: Conductores (Vista Socios)"
              checked={header.showConductores !== false}
              onChange={(v) => updateField("header", "showConductores", v)}
            />
            <FieldInput
              label="Texto del Botón"
              value={header.conductoresLabel}
              onChange={(v) => updateField("header", "conductoresLabel", v)}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Enlace: Categorías"
              checked={header.showCategorias !== false}
              onChange={(v) => updateField("header", "showCategorias", v)}
            />
            <FieldInput
              label="Texto del Enlace"
              value={header.categoriasLabel}
              onChange={(v) => updateField("header", "categoriasLabel", v)}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Enlace: Rewards"
              checked={header.showRewards !== false}
              onChange={(v) => updateField("header", "showRewards", v)}
            />
            <FieldInput
              label="Texto del Enlace"
              value={header.rewardsLabel}
              onChange={(v) => updateField("header", "rewardsLabel", v)}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Enlace: Ecosistema"
              checked={header.showEcosistema !== false}
              onChange={(v) => updateField("header", "showEcosistema", v)}
            />
            <div className="grid grid-cols-2 gap-2">
              <FieldInput
                label="Texto"
                value={header.ecosistemaLabel}
                onChange={(v) => updateField("header", "ecosistemaLabel", v)}
              />
              <FieldInput
                label="URL"
                value={header.ecosistemaUrl}
                onChange={(v) => updateField("header", "ecosistemaUrl", v)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3.5 space-y-2.5 md:col-span-2">
            <ToggleSwitch
              label="Botón Destacado: Descargar App"
              description="Podés apuntarlo a /descargas o directo a Google Play Store."
              checked={header.showDescargarApp !== false}
              onChange={(v) => updateField("header", "showDescargarApp", v)}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <FieldInput
                label="Texto Desktop"
                value={header.descargarAppLabel}
                onChange={(v) => updateField("header", "descargarAppLabel", v)}
              />
              <FieldInput
                label="Texto Móvil"
                value={header.descargarAppMobileLabel}
                onChange={(v) => updateField("header", "descargarAppMobileLabel", v)}
              />
              <FieldInput
                label="URL de Descarga (Google Play o /descargas)"
                value={header.descargarAppUrl}
                onChange={(v) => updateField("header", "descargarAppUrl", v)}
                placeholder="https://play.google.com/store/apps/details?id=ar.travelapp.client"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3. BOTONES ZONA DERECHA DEL HEADER */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#ff5a19]" />
          <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
            Header · Botones de Acción (Derecha) y Widget Travis
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ToggleSwitch
            label="Mostrar Teléfono en el Header"
            description="El número se edita en la pestaña 6 (Contacto & Footer)."
            checked={header.showPhone !== false}
            onChange={(v) => updateField("header", "showPhone", v)}
          />

          <ToggleSwitch
            label="Mostrar Botón Flotante Travis IA"
            description="Habilita o deshabilita el botón flotante omnicanal de Travis en la esquina inferior derecha."
            checked={header.showTravisWidget !== false}
            onChange={(v) => updateField("header", "showTravisWidget", v)}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Botón: Ingresar"
              checked={header.showIngresar !== false}
              onChange={(v) => updateField("header", "showIngresar", v)}
            />
            <div className="grid grid-cols-2 gap-2">
              <FieldInput
                label="Texto"
                value={header.ingresarLabel}
                onChange={(v) => updateField("header", "ingresarLabel", v)}
              />
              <FieldInput
                label="URL"
                value={header.ingresarUrl}
                onChange={(v) => updateField("header", "ingresarUrl", v)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <ToggleSwitch
              label="Botón: Crear Perfil"
              checked={header.showCrearPerfil !== false}
              onChange={(v) => updateField("header", "showCrearPerfil", v)}
            />
            <div className="grid grid-cols-2 gap-2">
              <FieldInput
                label="Texto"
                value={header.crearPerfilLabel}
                onChange={(v) => updateField("header", "crearPerfilLabel", v)}
              />
              <FieldInput
                label="URL"
                value={header.crearPerfilUrl}
                onChange={(v) => updateField("header", "crearPerfilUrl", v)}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 md:col-span-2">
            <ToggleSwitch
              label="Menú Botón Principal: Registrarse"
              description="Contiene las opciones desplegables de Registro Pasajero y Registro Conductor."
              checked={header.showRegistrarse !== false}
              onChange={(v) => updateField("header", "showRegistrarse", v)}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <FieldInput
                label="Texto Botón Registrarse"
                value={header.registrarseLabel}
                onChange={(v) => updateField("header", "registrarseLabel", v)}
              />
              <div className="space-y-2">
                <ToggleSwitch
                  label="Opción: Soy Pasajero"
                  checked={header.showRegistroPasajero !== false}
                  onChange={(v) => updateField("header", "showRegistroPasajero", v)}
                />
                <FieldInput
                  label="Texto Opción Pasajero"
                  value={header.registroPasajeroLabel}
                  onChange={(v) => updateField("header", "registroPasajeroLabel", v)}
                />
              </div>
              <div className="space-y-2">
                <ToggleSwitch
                  label="Opción: Soy Conductor"
                  checked={header.showRegistroConductor !== false}
                  onChange={(v) => updateField("header", "showRegistroConductor", v)}
                />
                <FieldInput
                  label="Texto Opción Conductor"
                  value={header.registroConductorLabel}
                  onChange={(v) => updateField("header", "registroConductorLabel", v)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. VISIBILIDAD DE SECCIONES DE LA LANDING */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-[#0a2a5b]" />
          <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
            Visibilidad de Secciones de la Web (Prender / Apagar Bloques)
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <ToggleSwitch
            label="Switcher Usuarios / Conductores"
            checked={sections.showHeroSwitcher !== false}
            onChange={(v) => updateField("sections", "showHeroSwitcher", v)}
          />
          <ToggleSwitch
            label="Métricas del Hero (3 columnas)"
            checked={sections.showHeroStats !== false}
            onChange={(v) => updateField("sections", "showHeroStats", v)}
          />
          <ToggleSwitch
            label="Bloque 2: 3 Tarjetas Modalidades"
            checked={sections.showServiceModalities !== false}
            onChange={(v) => updateField("sections", "showServiceModalities", v)}
          />
          <ToggleSwitch
            label="Sección Categorías de Transporte"
            checked={sections.showCategorias !== false}
            onChange={(v) => updateField("sections", "showCategorias", v)}
          />
          <ToggleSwitch
            label="Sección Beneficios Pasajero"
            checked={sections.showBeneficiosPasajero !== false}
            onChange={(v) => updateField("sections", "showBeneficiosPasajero", v)}
          />
          <ToggleSwitch
            label="Sección Modelo Híbrido Conductor"
            checked={sections.showModeloHibrido !== false}
            onChange={(v) => updateField("sections", "showModeloHibrido", v)}
          />
          <ToggleSwitch
            label="Tarjetas Beneficios Conductor"
            checked={sections.showDriverBenefits !== false}
            onChange={(v) => updateField("sections", "showDriverBenefits", v)}
          />
          <ToggleSwitch
            label="Bloque Split de Pagos Conductor"
            checked={sections.showDriverSplitPayments !== false}
            onChange={(v) => updateField("sections", "showDriverSplitPayments", v)}
          />
          <ToggleSwitch
            label="Tarjeta Requisitos Conductores"
            checked={sections.showDriverRequirements !== false}
            onChange={(v) => updateField("sections", "showDriverRequirements", v)}
          />
          <ToggleSwitch
            label="Sección Programa Rewards"
            checked={sections.showRewardsSection !== false}
            onChange={(v) => updateField("sections", "showRewardsSection", v)}
          />
          <ToggleSwitch
            label="Sección Preguntas Frecuentes (FAQ)"
            checked={sections.showFaqSection !== false}
            onChange={(v) => updateField("sections", "showFaqSection", v)}
          />
          <ToggleSwitch
            label="Pie de Página (Footer)"
            checked={sections.showFooter !== false}
            onChange={(v) => updateField("sections", "showFooter", v)}
          />
        </div>
      </div>

      {/* 5. POPUP NOSOTROS: VISIÓN, MISIÓN Y VALORES */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#0a2a5b]" />
          <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
            Popup Institucional &ldquo;Nosotros&rdquo; (Visión, Misión y Valores)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <FieldInput
              label="Título Visión"
              value={nosotros.visionTitle}
              onChange={(v) => updateField("nosotros", "visionTitle", v)}
            />
            <FieldTextarea
              label="Texto Visión"
              rows={4}
              value={nosotros.visionText}
              onChange={(v) => updateField("nosotros", "visionText", v)}
            />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <FieldInput
              label="Título Misión"
              value={nosotros.misionTitle}
              onChange={(v) => updateField("nosotros", "misionTitle", v)}
            />
            <FieldTextarea
              label="Texto Misión"
              rows={4}
              value={nosotros.misionText}
              onChange={(v) => updateField("nosotros", "misionText", v)}
            />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
            <FieldInput
              label="Título Valores"
              value={nosotros.valoresTitle}
              onChange={(v) => updateField("nosotros", "valoresTitle", v)}
            />
            <FieldTextarea
              label="Texto Valores"
              rows={4}
              value={nosotros.valoresText}
              onChange={(v) => updateField("nosotros", "valoresText", v)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * EXTRAS TAB 1 (HERO): Despachador Web (etiquetas + botones ON/OFF) y Métricas del Hero
 */
export function TravelCabDispatcherAndStatsEditor({
  data,
  setData,
  updateField,
}: EditorProps) {
  const dispatcher = {
    ...DEFAULT_TRAVELCAB_CMS.dispatcher,
    ...(data?.dispatcher || {}),
  };
  const stats = Array.isArray(data?.hero?.stats)
    ? data.hero.stats
    : DEFAULT_TRAVELCAB_CMS.hero.stats;

  const updateStat = (idx: number, field: "value" | "label", value: string) => {
    const next = [...stats];
    next[idx] = { ...next[idx], [field]: value };
    setData((prev: any) => ({
      ...prev,
      hero: { ...(prev?.hero || DEFAULT_TRAVELCAB_CMS.hero), stats: next },
    }));
  };

  return (
    <div className="space-y-8 border-t border-slate-200 pt-6">
      {/* Despachador Web */}
      <div className="space-y-4">
        <div>
          <h4 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[#ff5a19]" />
            Despachador Web Inteligente (Panel Izquierdo Hero Usuarios)
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Editá títulos, campos, botones y activá o desactivá modalidades y formas de pago.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <FieldInput
            label="Badge Superior Despachador"
            value={dispatcher.badge}
            onChange={(v) => updateField("dispatcher", "badge", v)}
          />
          <FieldInput
            label="Título Despachador"
            value={dispatcher.title}
            onChange={(v) => updateField("dispatcher", "title", v)}
          />
          <FieldInput
            label="Etiqueta Origen"
            value={dispatcher.pickupLabel}
            onChange={(v) => updateField("dispatcher", "pickupLabel", v)}
          />
          <FieldInput
            label="Placeholder Origen"
            value={dispatcher.pickupPlaceholder}
            onChange={(v) => updateField("dispatcher", "pickupPlaceholder", v)}
          />
          <FieldInput
            label="Etiqueta Destino"
            value={dispatcher.dropoffLabel}
            onChange={(v) => updateField("dispatcher", "dropoffLabel", v)}
          />
          <FieldInput
            label="Placeholder Destino"
            value={dispatcher.dropoffPlaceholder}
            onChange={(v) => updateField("dispatcher", "dropoffPlaceholder", v)}
          />
          <FieldInput
            label="Etiqueta Forma de Pago"
            value={dispatcher.paymentMethodLabel}
            onChange={(v) => updateField("dispatcher", "paymentMethodLabel", v)}
          />
          <FieldInput
            label="Texto Botón Calcular Tarifa"
            value={dispatcher.ctaButtonText}
            onChange={(v) => updateField("dispatcher", "ctaButtonText", v)}
          />
          <FieldInput
            label="Texto Botón Pedir Viaje (en Mapa)"
            value={dispatcher.requestTripButtonText}
            onChange={(v) => updateField("dispatcher", "requestTripButtonText", v)}
          />
          <div className="md:col-span-2">
            <FieldTextarea
              label="Texto Legal / Aclaración inferior del Despachador"
              rows={2}
              value={dispatcher.legalText}
              onChange={(v) => updateField("dispatcher", "legalText", v)}
            />
          </div>
        </div>

        {/* Modalidades ON/OFF */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            Botones de Modalidad en el Despachador
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-2">
              <ToggleSwitch
                label="Movilidad Urbana"
                checked={dispatcher.showModalityMU !== false}
                onChange={(v) => updateField("dispatcher", "showModalityMU", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.modalityMULabel}
                onChange={(v) => updateField("dispatcher", "modalityMULabel", v)}
              />
            </div>
            <div className="space-y-2">
              <ToggleSwitch
                label="Compartido (ARC)"
                checked={dispatcher.showModalityARC !== false}
                onChange={(v) => updateField("dispatcher", "showModalityARC", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.modalityARCLabel}
                onChange={(v) => updateField("dispatcher", "modalityARCLabel", v)}
              />
            </div>
            <div className="space-y-2">
              <ToggleSwitch
                label="Traslados"
                checked={dispatcher.showModalityTRANSFER !== false}
                onChange={(v) => updateField("dispatcher", "showModalityTRANSFER", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.modalityTRANSFERLabel}
                onChange={(v) => updateField("dispatcher", "modalityTRANSFERLabel", v)}
              />
            </div>
          </div>
        </div>

        {/* Medios de Pago ON/OFF */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <p className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            Botones de Forma de Pago en el Despachador
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-2">
              <ToggleSwitch
                label="Efectivo"
                checked={dispatcher.showPayEfectivo !== false}
                onChange={(v) => updateField("dispatcher", "showPayEfectivo", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.payEfectivoLabel}
                onChange={(v) => updateField("dispatcher", "payEfectivoLabel", v)}
              />
            </div>
            <div className="space-y-2">
              <ToggleSwitch
                label="Mercado Pago / Tarjeta"
                checked={dispatcher.showPayMercadoPago !== false}
                onChange={(v) => updateField("dispatcher", "showPayMercadoPago", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.payMercadoPagoLabel}
                onChange={(v) => updateField("dispatcher", "payMercadoPagoLabel", v)}
              />
            </div>
            <div className="space-y-2">
              <ToggleSwitch
                label="Puntos Rewards"
                checked={dispatcher.showPayRewards !== false}
                onChange={(v) => updateField("dispatcher", "showPayRewards", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={dispatcher.payRewardsLabel}
                onChange={(v) => updateField("dispatcher", "payRewardsLabel", v)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Métricas del Hero */}
      <div className="space-y-3 border-t border-slate-200 pt-6">
        <h4 className="text-sm font-extrabold text-slate-800">
          Métricas del Hero (3 Columnas Inferiores)
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {stats.map((st: any, idx: number) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <p className="text-[10px] font-extrabold uppercase text-slate-400">
                Métrica #{idx + 1}
              </p>
              <FieldInput
                label="Valor (ej: 4.9/5)"
                value={st.value}
                onChange={(v) => updateStat(idx, "value", v)}
              />
              <FieldInput
                label="Etiqueta"
                value={st.label}
                onChange={(v) => updateStat(idx, "label", v)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * EXTRAS TAB 2 (SERVICIOS): Encabezados Bloque 2 / Categorías + Beneficios Pasajero
 */
export function TravelCabServiciosExtrasEditor({
  data,
  setData,
  updateField,
}: EditorProps) {
  const modSec = {
    ...DEFAULT_TRAVELCAB_CMS.serviceModalitiesSection,
    ...(data?.serviceModalitiesSection || {}),
  };
  const catSec = {
    ...DEFAULT_TRAVELCAB_CMS.categoriasSection,
    ...(data?.categoriasSection || {}),
  };
  const passengers = {
    ...DEFAULT_TRAVELCAB_CMS.passengers,
    ...(data?.passengers || {}),
  };
  const benefits = Array.isArray(passengers.benefits)
    ? passengers.benefits
    : DEFAULT_TRAVELCAB_CMS.passengers.benefits;

  const updateBenefit = (idx: number, field: string, value: string) => {
    const next = [...benefits];
    next[idx] = { ...next[idx], [field]: value };
    setData((prev: any) => ({
      ...prev,
      passengers: { ...(prev?.passengers || DEFAULT_TRAVELCAB_CMS.passengers), benefits: next },
    }));
  };

  const addBenefit = () => {
    const next = [
      ...benefits,
      {
        id: `b_${Date.now()}`,
        icon: "ShieldCheck",
        title: "Nuevo Beneficio",
        description: "Descripción del beneficio para pasajeros.",
      },
    ];
    setData((prev: any) => ({
      ...prev,
      passengers: { ...(prev?.passengers || DEFAULT_TRAVELCAB_CMS.passengers), benefits: next },
    }));
  };

  const removeBenefit = (idx: number) => {
    const next = benefits.filter((_: any, i: number) => i !== idx);
    setData((prev: any) => ({
      ...prev,
      passengers: { ...(prev?.passengers || DEFAULT_TRAVELCAB_CMS.passengers), benefits: next },
    }));
  };

  return (
    <div className="space-y-8 border-t border-slate-200 pt-6">
      {/* Encabezados Bloque 2 & Categorías */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0a2a5b]">
            Encabezado Bloque 2 (3 Modalidades)
          </h4>
          <FieldInput
            label="Badge"
            value={modSec.badge}
            onChange={(v) => updateField("serviceModalitiesSection", "badge", v)}
          />
          <FieldInput
            label="Título"
            value={modSec.title}
            onChange={(v) => updateField("serviceModalitiesSection", "title", v)}
          />
          <ToggleSwitch
            label="Mostrar botón 'Ver criterios de selección'"
            checked={modSec.showCriteriaButton !== false}
            onChange={(v) => updateField("serviceModalitiesSection", "showCriteriaButton", v)}
          />
          <FieldInput
            label="Texto botón criterios"
            value={modSec.criteriaButtonText}
            onChange={(v) => updateField("serviceModalitiesSection", "criteriaButtonText", v)}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0a2a5b]">
            Encabezado Categorías de Transporte
          </h4>
          <FieldInput
            label="Badge"
            value={catSec.badge}
            onChange={(v) => updateField("categoriasSection", "badge", v)}
          />
          <FieldInput
            label="Título"
            value={catSec.title}
            onChange={(v) => updateField("categoriasSection", "title", v)}
          />
          <FieldTextarea
            label="Subtítulo"
            rows={3}
            value={catSec.subtitle}
            onChange={(v) => updateField("categoriasSection", "subtitle", v)}
          />
        </div>
      </div>

      {/* Beneficios Pasajero */}
      <div className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-extrabold text-slate-800">
              Sección: Beneficios para Pasajeros (&ldquo;¿Por qué viajar con TravelCab?&rdquo;)
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Editá el título, botón CTA y cada una de las tarjetas de beneficios.
            </p>
          </div>
          <button
            type="button"
            onClick={addBenefit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0a2a5b] bg-[#0a2a5b]/5 px-3 py-1.5 text-xs font-bold text-[#0a2a5b] hover:bg-[#0a2a5b] hover:text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar Beneficio
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <FieldInput
            label="Badge"
            value={passengers.badge}
            onChange={(v) => updateField("passengers", "badge", v)}
          />
          <FieldInput
            label="Título"
            value={passengers.title}
            onChange={(v) => updateField("passengers", "title", v)}
          />
          <div className="md:col-span-2">
            <FieldTextarea
              label="Subtítulo"
              rows={2}
              value={passengers.subtitle}
              onChange={(v) => updateField("passengers", "subtitle", v)}
            />
          </div>
          <ToggleSwitch
            label="Mostrar botón CTA (Crear Cuenta)"
            checked={passengers.showCta !== false}
            onChange={(v) => updateField("passengers", "showCta", v)}
          />
          <FieldInput
            label="Texto del Botón CTA"
            value={passengers.ctaText}
            onChange={(v) => updateField("passengers", "ctaText", v)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {benefits.map((b: any, idx: number) => (
            <div key={b.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 relative">
              <button
                type="button"
                onClick={() => removeBenefit(idx)}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white border border-slate-200 text-red-500 hover:bg-red-50 cursor-pointer"
                title="Eliminar beneficio"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <div className="grid grid-cols-2 gap-2 pr-8">
                <FieldInput
                  label="Título"
                  value={b.title}
                  onChange={(v) => updateBenefit(idx, "title", v)}
                />
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Ícono</label>
                  <select
                    value={b.icon || "ShieldCheck"}
                    onChange={(e) => updateBenefit(idx, "icon", e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white text-slate-800"
                  >
                    {["ShieldCheck", "UserCheck", "CreditCard", "Gift", "Award", "Zap", "Phone", "Coins", "Wallet"].map((ic) => (
                      <option key={ic} value={ic}>{ic}</option>
                    ))}
                  </select>
                </div>
              </div>
              <FieldTextarea
                label="Descripción"
                rows={2}
                value={b.description}
                onChange={(v) => updateBenefit(idx, "description", v)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * EXTRAS TAB 3 (CONDUCTORES): Etiquetas Híbrido + 3 Beneficios Conductor + Botones Requisitos
 */
export function TravelCabConductoresExtrasEditor({
  data,
  setData,
  updateField,
}: EditorProps) {
  const tipos = { ...DEFAULT_TRAVELCAB_CMS.tiposTrabajo, ...(data?.tiposTrabajo || {}) };
  const driverBenefits = Array.isArray(data?.drivers?.benefits)
    ? data.drivers.benefits
    : DEFAULT_TRAVELCAB_CMS.drivers.benefits;
  const reqs = {
    ...DEFAULT_TRAVELCAB_CMS.driverRequirements,
    ...(data?.driverRequirements || {}),
  };

  const updateDriverBenefit = (idx: number, field: string, value: string) => {
    const next = [...driverBenefits];
    next[idx] = { ...next[idx], [field]: value };
    setData((prev: any) => ({
      ...prev,
      drivers: { ...(prev?.drivers || DEFAULT_TRAVELCAB_CMS.drivers), benefits: next },
    }));
  };

  const addDriverBenefit = () => {
    const next = [
      ...driverBenefits,
      { icon: "ShieldCheck", title: "Nuevo Beneficio", description: "Descripción para conductores." },
    ];
    setData((prev: any) => ({
      ...prev,
      drivers: { ...(prev?.drivers || DEFAULT_TRAVELCAB_CMS.drivers), benefits: next },
    }));
  };

  const removeDriverBenefit = (idx: number) => {
    const next = driverBenefits.filter((_: any, i: number) => i !== idx);
    setData((prev: any) => ({
      ...prev,
      drivers: { ...(prev?.drivers || DEFAULT_TRAVELCAB_CMS.drivers), benefits: next },
    }));
  };

  return (
    <div className="space-y-6 border-t border-slate-200 pt-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FieldInput
          label="Badge Superior Híbrido"
          value={tipos.badge}
          onChange={(v) => updateField("tiposTrabajo", "badge", v)}
        />
        <FieldInput
          label="Pie Comisión (Etiqueta)"
          value={tipos.comisionFooterLabel}
          onChange={(v) => updateField("tiposTrabajo", "comisionFooterLabel", v)}
        />
        <FieldInput
          label="Pie Comisión (Valor ej: 15% Fijo)"
          value={tipos.comisionFooterValue}
          onChange={(v) => updateField("tiposTrabajo", "comisionFooterValue", v)}
        />
        <FieldInput
          label="Pie Membresía (Etiqueta)"
          value={tipos.membresiaFooterLabel}
          onChange={(v) => updateField("tiposTrabajo", "membresiaFooterLabel", v)}
        />
        <FieldInput
          label="Pie Membresía (Valor ej: 100% tuyos)"
          value={tipos.membresiaFooterValue}
          onChange={(v) => updateField("tiposTrabajo", "membresiaFooterValue", v)}
        />
        <FieldInput
          label="Texto Botón Inferior Registro"
          value={tipos.bottomCtaText}
          onChange={(v) => updateField("tiposTrabajo", "bottomCtaText", v)}
        />
        <ToggleSwitch
          label="Mostrar Botón Registro Conductor (pie de bloque)"
          checked={tipos.showBottomCta !== false}
          onChange={(v) => updateField("tiposTrabajo", "showBottomCta", v)}
        />
        <FieldInput
          label="Texto Botón Requisitos"
          value={reqs.buttonText}
          onChange={(v) => updateField("driverRequirements", "buttonText", v)}
        />
        <FieldInput
          label="Texto Botón Modal Requisitos"
          value={reqs.modalCtaText}
          onChange={(v) => updateField("driverRequirements", "modalCtaText", v)}
        />
      </div>

      {/* Beneficios Conductores */}
      <div className="space-y-3 border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#0a2a5b]" />
            Tarjetas de Beneficios para Conductores
          </h4>
          <button
            type="button"
            onClick={addDriverBenefit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0a2a5b] bg-[#0a2a5b]/5 px-3 py-1.5 text-xs font-bold text-[#0a2a5b] hover:bg-[#0a2a5b] hover:text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar Tarjeta
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {driverBenefits.map((b: any, idx: number) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 relative">
              <button
                type="button"
                onClick={() => removeDriverBenefit(idx)}
                className="absolute top-2.5 right-2.5 p-1 rounded-lg bg-white border border-slate-200 text-red-500 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <FieldInput
                label="Título"
                value={b.title}
                onChange={(v) => updateDriverBenefit(idx, "title", v)}
              />
              <FieldTextarea
                label="Descripción"
                rows={3}
                value={b.description}
                onChange={(v) => updateDriverBenefit(idx, "description", v)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * EXTRAS TAB 4 (REWARDS): Textos sobre imagen + Botón CTA
 */
export function TravelCabRewardsExtrasEditor({
  data,
  updateField,
}: EditorProps) {
  const rew = { ...DEFAULT_TRAVELCAB_CMS.resumenRewards, ...(data?.resumenRewards || {}) };
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-200 pt-5">
      <FieldInput
        label="Título sobre la Imagen (Overlay)"
        value={rew.overlayTitle}
        onChange={(v) => updateField("resumenRewards", "overlayTitle", v)}
      />
      <FieldInput
        label="Subtítulo sobre la Imagen (Overlay)"
        value={rew.overlaySubtitle}
        onChange={(v) => updateField("resumenRewards", "overlaySubtitle", v)}
      />
      <ToggleSwitch
        label="Mostrar Botón CTA Rewards"
        checked={rew.showCta !== false}
        onChange={(v) => updateField("resumenRewards", "showCta", v)}
      />
      <FieldInput
        label="Texto del Botón CTA Rewards"
        value={rew.ctaText}
        onChange={(v) => updateField("resumenRewards", "ctaText", v)}
      />
    </div>
  );
}

/**
 * EDITOR COMPLETO DE FOOTER (TAB 6: LEGALES & FOOTER)
 * Permite editar 100% del footer, incluyendo Domicilio Comercial, Razón Social, CUIT, Email,
 * links visibles/ocultos y enlaces personalizados.
 */
export function TravelCabFooterEditor({
  data,
  setData,
  updateField,
}: EditorProps) {
  const footer = { ...DEFAULT_TRAVELCAB_CMS.footer, ...(data?.footer || {}) };
  const contact = { ...DEFAULT_TRAVELCAB_CMS.contact, ...(data?.contact || {}) };
  const customLinks = Array.isArray(footer.customLinks) ? footer.customLinks : [];

  const computedLegalPreview =
    footer.legalLineOverride?.trim() ||
    [
      footer.razonSocial?.trim(),
      footer.cuit?.trim() ? `CUIT ${footer.cuit.trim()}` : "",
      footer.domicilioComercial?.trim(),
      footer.emailOficial?.trim(),
    ]
      .filter(Boolean)
      .join(" · ");

  const addCustomLink = () => {
    const next = [
      ...customLinks,
      { id: `fl_${Date.now()}`, label: "Nuevo Enlace", url: "https://travelapp.ar", openInNewTab: true },
    ];
    updateField("footer", "customLinks", next);
  };

  const updateCustomLink = (idx: number, field: string, value: any) => {
    const next = [...customLinks];
    next[idx] = { ...next[idx], [field]: value };
    setData((prev: any) => ({
      ...prev,
      footer: { ...(prev?.footer || DEFAULT_TRAVELCAB_CMS.footer), customLinks: next },
    }));
  };

  const removeCustomLink = (idx: number) => {
    const next = customLinks.filter((_: any, i: number) => i !== idx);
    updateField("footer", "customLinks", next);
  };

  return (
    <div className="space-y-6">
      {/* 1. DOMICILIO COMERCIAL & DATOS EMPRESARIALES DEL FOOTER */}
      <div className="rounded-2xl border-2 border-[#0a2a5b]/20 bg-blue-50/40 p-5 space-y-4">
        <div>
          <h4 className="text-sm font-extrabold text-[#0a2a5b]">
            Datos Comerciales, Domicilio y Línea Inferior del Footer (100% Editable)
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            Desde acá editás el <strong>Domicilio Comercial</strong> (en lugar del domicilio fiscal), Razón Social, CUIT, Email y Copyright que aparecen al pie de TravelCab.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <FieldInput
            label="Razón Social"
            value={footer.razonSocial}
            onChange={(v) => updateField("footer", "razonSocial", v)}
            placeholder="TravelApp S.A.S."
          />
          <FieldInput
            label="CUIT"
            value={footer.cuit}
            onChange={(v) => updateField("footer", "cuit", v)}
            placeholder="30-71922034-3"
          />
          <div className="md:col-span-2">
            <FieldInput
              label="Domicilio Comercial (Visible en Footer — reemplaza al domicilio fiscal)"
              value={footer.domicilioComercial}
              onChange={(v) => updateField("footer", "domicilioComercial", v)}
              placeholder="Ej: Av. Aconquija 1234, Yerba Buena, Tucumán / San Miguel de Tucumán, Argentina"
            />
          </div>
          <FieldInput
            label="Email Oficial en Footer"
            value={footer.emailOficial}
            onChange={(v) => updateField("footer", "emailOficial", v)}
            placeholder="hola@travelapp.ar"
          />
          <FieldInput
            label="Texto Copyright (Izquierda)"
            value={footer.copyright}
            onChange={(v) => updateField("footer", "copyright", v)}
          />
          <div className="md:col-span-2">
            <FieldInput
              label="Texto Libre Completo para la Línea Legal (Opcional · si escribís acá reemplaza los 4 campos de arriba)"
              value={footer.legalLineOverride}
              onChange={(v) => updateField("footer", "legalLineOverride", v)}
              placeholder="Dejalo vacío para armar automáticamente Razón Social · CUIT · Domicilio Comercial · Email"
            />
          </div>
        </div>

        {/* Vista previa en vivo de la línea del footer */}
        <div className="rounded-xl bg-slate-950 px-4 py-3 text-slate-300 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-semibold">
          <span>{footer.copyright || "—"}</span>
          <span className="text-orange-300">{computedLegalPreview || "(Línea legal oculta)"}</span>
        </div>
      </div>

      {/* 2. LOGO, DESCRIPCIÓN Y CONTACTO VISIBLE EN FOOTER */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
          Logo, Descripción y Teléfonos del Footer
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <ToggleSwitch
            label="Mostrar Logo en Footer"
            checked={footer.showLogo !== false}
            onChange={(v) => updateField("footer", "showLogo", v)}
          />
          <ToggleSwitch
            label="Mostrar Teléfono en Footer"
            checked={footer.showPhone !== false}
            onChange={(v) => updateField("footer", "showPhone", v)}
          />
          <ToggleSwitch
            label="Mostrar WhatsApp en Footer"
            checked={footer.showWhatsapp !== false}
            onChange={(v) => updateField("footer", "showWhatsapp", v)}
          />
          <ToggleSwitch
            label="Mostrar Botones Redes Sociales"
            checked={footer.showSocials !== false}
            onChange={(v) => updateField("footer", "showSocials", v)}
          />
          <ToggleSwitch
            label="Mostrar Sellos ARCA / AAIP"
            checked={footer.showLegalSeals !== false}
            onChange={(v) => updateField("footer", "showLegalSeals", v)}
          />
          <ToggleSwitch
            label="Mostrar Línea Legal Inferior"
            checked={footer.showLegalLine !== false}
            onChange={(v) => updateField("footer", "showLegalLine", v)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FieldInput
            label="URL Logo Footer"
            value={footer.logoUrl}
            onChange={(v) => updateField("footer", "logoUrl", v)}
            placeholder="/assets/travelcab_blanco.svg"
          />
          <FieldInput
            label="Teléfono de Atención (Header y Footer)"
            value={contact.phone}
            onChange={(v) => updateField("contact", "phone", v)}
            placeholder="0810-220-0018"
          />
          <FieldInput
            label="WhatsApp Visible en Footer"
            value={contact.whatsappDisplay}
            onChange={(v) => updateField("contact", "whatsappDisplay", v)}
            placeholder="+54 9 381 200-0712"
          />
          <div className="md:col-span-3">
            <FieldInput
              label="Descripción / Bajada opcional debajo del logo del Footer (dejalo vacío para ocultar)"
              value={footer.description}
              onChange={(v) => updateField("footer", "description", v)}
              placeholder="Ej: Movilidad urbana y corporativa en Tucumán"
            />
          </div>
        </div>
      </div>

      {/* 3. ENLACES DEL FOOTER (ACTIVAR/DESACTIVAR Y EDITAR) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[#0a2a5b]" />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Enlaces del Footer (Activar / Desactivar y Renombrar)
            </h4>
          </div>
          <button
            type="button"
            onClick={addCustomLink}
            className="inline-flex items-center gap-1 rounded-lg border border-[#0a2a5b] bg-white px-3 py-1.5 text-xs font-bold text-[#0a2a5b] hover:bg-[#0a2a5b] hover:text-white transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Agregar Enlace Extra
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Quiénes Somos (Modal)"
              checked={footer.showQuienesSomos !== false}
              onChange={(v) => updateField("footer", "showQuienesSomos", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.quienesSomosLabel}
              onChange={(v) => updateField("footer", "quienesSomosLabel", v)}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Términos y Condiciones (Modal)"
              checked={footer.showTerminos !== false}
              onChange={(v) => updateField("footer", "showTerminos", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.terminosLabel}
              onChange={(v) => updateField("footer", "terminosLabel", v)}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Políticas de Privacidad (Modal)"
              checked={footer.showPrivacidad !== false}
              onChange={(v) => updateField("footer", "showPrivacidad", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.privacidadLabel}
              onChange={(v) => updateField("footer", "privacidadLabel", v)}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Cookies"
              checked={footer.showCookies !== false}
              onChange={(v) => updateField("footer", "showCookies", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.cookiesLabel}
              onChange={(v) => updateField("footer", "cookiesLabel", v)}
            />
            <FieldInput
              label="URL"
              value={footer.cookiesUrl}
              onChange={(v) => updateField("footer", "cookiesUrl", v)}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Eliminación de Datos"
              checked={footer.showEliminacionDatos !== false}
              onChange={(v) => updateField("footer", "showEliminacionDatos", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.eliminacionDatosLabel}
              onChange={(v) => updateField("footer", "eliminacionDatosLabel", v)}
            />
            <FieldInput
              label="URL"
              value={footer.eliminacionDatosUrl}
              onChange={(v) => updateField("footer", "eliminacionDatosUrl", v)}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <ToggleSwitch
              label="Trabajá con Nosotros"
              checked={footer.showTrabajaConNosotros !== false}
              onChange={(v) => updateField("footer", "showTrabajaConNosotros", v)}
            />
            <FieldInput
              label="Texto"
              value={footer.trabajaConNosotrosLabel}
              onChange={(v) => updateField("footer", "trabajaConNosotrosLabel", v)}
            />
            <FieldInput
              label="URL"
              value={footer.trabajaConNosotrosUrl}
              onChange={(v) => updateField("footer", "trabajaConNosotrosUrl", v)}
            />
          </div>
        </div>

        {/* Enlaces Personalizados Extra */}
        {customLinks.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <p className="text-[11px] font-bold text-slate-600 uppercase">Enlaces Personalizados Extra</p>
            {customLinks.map((lnk: any, idx: number) => (
              <div key={lnk.id || idx} className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-2 items-end bg-white p-3 rounded-lg border border-slate-200">
                <FieldInput
                  label="Texto del Enlace"
                  value={lnk.label}
                  onChange={(v) => updateCustomLink(idx, "label", v)}
                />
                <FieldInput
                  label="URL Destino"
                  value={lnk.url}
                  onChange={(v) => updateCustomLink(idx, "url", v)}
                />
                <button
                  type="button"
                  onClick={() => removeCustomLink(idx)}
                  className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  title="Eliminar enlace"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
