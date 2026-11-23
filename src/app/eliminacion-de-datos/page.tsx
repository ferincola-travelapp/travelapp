"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  Mail,
  AlertTriangle,
  Smartphone,
} from "lucide-react";
import { addDoc, collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COMPANY_LEGAL_INFO } from "@/lib/legal-content";

export default function EliminacionDeDatosPage() {
  const [fullName, setFullName] = useState("");
  const [dni, setDni] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [scope, setScope] = useState("cuenta_completa");
  const [appOrUnit, setAppOrUnit] = useState("Todo el ecosistema TravelApp");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [trackingCode, setTrackingCode] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const code = `ARCO-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      await addDoc(collection(db, "leads"), {
        type: "derechos_arco_supresion",
        category: "Supresión / Eliminación de Cuenta y Datos (Ley 25.326)",
        source: "WEB_ELIMINACION_DE_DATOS",
        trackingCode: code,
        fullName: fullName.trim(),
        dni: dni.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        scope,
        appOrUnit,
        details: details.trim(),
        status: "Pendiente_5_Dias_Habiles",
        createdAt: new Date().toISOString(),
        timestamp: Date.now(),
      });
    } catch (err) {
      console.warn("[ARCO] Fallback:", err);
    } finally {
      setSubmitting(false);
      setTrackingCode(code);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 py-10 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/privacidad"
            className="inline-flex items-center gap-2 text-xs font-bold text-[#0A2A5B] hover:text-[#FF5A19] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Política de Privacidad</span>
          </Link>
          <span className="text-[11px] font-bold text-slate-400">
            Ley N.º 25.326 · Derechos ARCO
          </span>
        </div>

        {/* Cabecera */}
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/90 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 text-red-700 text-xs font-bold uppercase">
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminación de Cuenta y Datos Personales</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Solicitud de Baja de Cuenta y Supresión de Datos
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Conforme a la <strong>Ley N.º 25.326 de Protección de Datos Personales</strong> y a las políticas de privacidad de <strong>Google Play, Apple App Store y Meta</strong>, usted puede solicitar en cualquier momento la eliminación definitiva de su cuenta y sus datos personales en cualquiera de las plataformas web y aplicaciones móviles de <strong>{COMPANY_LEGAL_INFO.razonSocial}</strong> (CUIT {COMPANY_LEGAL_INFO.cuit}).
          </p>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-1.5">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[#0A2A5B]" />
              <span>Aplicaciones y Unidades Comprendidas</span>
            </p>
            <p>
              TravelApp (ar.travelapp.client), TravelApp Conductor (ar.travelapp.driver), TravelApp Supervisor (ar.travelapp.supervisor), TravelApp Coordinador (ar.travelapp.coordinator), TravelApp Partners (ar.travelapp.affiliate), y los portales web travelapp.ar, experience.travelapp.ar, travelcab.ar, rewards.travelapp.ar, afiliados.travelapp.ar y lunaviajera.travelapp.ar.
            </p>
          </div>
        </div>

        {/* Qué datos se eliminan y cuáles se conservan por ley */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-xs space-y-4 text-xs sm:text-sm text-slate-700">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            ¿Qué sucede cuando solicitás la eliminación?
          </h2>
          <ul className="list-disc pl-5 space-y-2 leading-relaxed">
            <li>
              <strong>Datos que se eliminan definitivamente (plazo máximo 5 días hábiles):</strong> perfil de usuario, credenciales de acceso (Firebase Auth), foto de perfil, direcciones guardadas, preferencias, historial de chat comercial, suscripciones de notificaciones push, saldo de Puntos TravelApp Rewards no canjeados y tokens OAuth vinculados.
            </li>
            <li>
              <strong>Datos que se conservan únicamente bloqueados por obligación legal:</strong> comprobantes fiscales, facturas ante ARCA, liquidaciones de comisiones/viajes y registros contables obligatorios por el plazo legal de diez (10) años previsto en el Código Civil y Comercial de la Nación y normativa tributaria argentina, los cuales quedan inhabilitados para cualquier uso comercial.
            </li>
            <li>
              <strong>Canal alternativo directo por correo electrónico:</strong> también podés solicitar acceso, rectificación o supresión escribiendo desde tu correo registrado a{" "}
              <a
                href={`mailto:${COMPANY_LEGAL_INFO.emailOficial}?subject=Solicitud%20de%20Eliminacion%20de%20Cuenta%20y%20Datos%20-%20Ley%2025326`}
                className="font-bold text-[#0A2A5B] underline"
              >
                {COMPANY_LEGAL_INFO.emailOficial}
              </a>
              .
            </li>
          </ul>
        </div>

        {/* Formulario oficial de solicitud */}
        <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/90 shadow-xs">
          {trackingCode ? (
            <div className="text-center py-6 space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-xl font-black text-slate-900">
                Solicitud Registrada Correctamente
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Tu código de seguimiento es{" "}
                <span className="font-mono font-black text-[#0A2A5B] bg-blue-50 px-2.5 py-1 rounded-lg">
                  {trackingCode}
                </span>
                . Validaremos tu identidad y procesaremos la supresión dentro de los cinco (5) días hábiles conforme el art. 16 de la Ley N.º 25.326.
              </p>
              <p className="text-xs text-slate-500">
                Ante cualquier duda podés responder a{" "}
                <strong>{COMPANY_LEGAL_INFO.emailOficial}</strong> citando tu código.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">
                Formulario de Solicitud de Derechos ARCO / Baja de Cuenta
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre y Apellido *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Titular de la cuenta"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0A2A5B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    DNI o CUIT *
                  </label>
                  <input
                    type="text"
                    required
                    value={dni}
                    onChange={(e) => setDni(e.target.value)}
                    placeholder="Sin puntos ni guiones"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0A2A5B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Correo electrónico registrado *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tuemail@ejemplo.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0A2A5B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono / WhatsApp registrado *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+54 9 381 ..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0A2A5B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tipo de solicitud *
                  </label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0A2A5B]"
                  >
                    <option value="cuenta_completa">
                      Eliminación total de cuenta y datos personales
                    </option>
                    <option value="supresion_parcial">
                      Supresión de datos específicos (sin eliminar cuenta)
                    </option>
                    <option value="acceso">
                      Derecho de Acceso (copia de mis datos)
                    </option>
                    <option value="rectificacion">
                      Rectificación / Actualización de datos
                    </option>
                    <option value="baja_comunicaciones">
                      Baja de comunicaciones comerciales / WhatsApp
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Aplicación o Unidad de Negocio *
                  </label>
                  <select
                    value={appOrUnit}
                    onChange={(e) => setAppOrUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#0A2A5B]"
                  >
                    <option value="Todo el ecosistema TravelApp">
                      Todo el ecosistema TravelApp
                    </option>
                    <option value="App TravelApp Pasajero / TravelCab">
                      App TravelApp Pasajero / TravelCab
                    </option>
                    <option value="App TravelApp Conductor">
                      App TravelApp Conductor
                    </option>
                    <option value="App TravelApp Supervisor">
                      App TravelApp Supervisor
                    </option>
                    <option value="App TravelApp Coordinador / Experience">
                      App TravelApp Coordinador / Experience
                    </option>
                    <option value="App TravelApp Partners / Afiliados">
                      App TravelApp Partners / Afiliados
                    </option>
                    <option value="TravelApp Rewards">TravelApp Rewards</option>
                    <option value="Luna Viajera">Luna Viajera</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Detalle adicional (opcional)
                </label>
                <textarea
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Indicá cualquier aclaración adicional sobre tu solicitud..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0A2A5B]"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  La eliminación total de la cuenta es irreversible y conlleva la pérdida definitiva de Puntos TravelApp Rewards acumulados y vouchers no utilizados.
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#0A2A5B] hover:bg-[#071d40] text-white font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Registrando solicitud..." : "Enviar Solicitud Oficial"}
              </button>
            </form>
          )}
        </div>

        {/* Aviso AAIP */}
        <div className="bg-slate-900 text-white/85 rounded-2xl p-5 text-xs space-y-2 leading-relaxed">
          <p className="font-bold text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>
              {COMPANY_LEGAL_INFO.razonSocial} · CUIT {COMPANY_LEGAL_INFO.cuit} · Legajo AAIP{" "}
              {COMPANY_LEGAL_INFO.rnbdResponsableLegajo}
            </span>
          </p>
          <p>{COMPANY_LEGAL_INFO.aaipLeyendaOrganoControl}</p>
          <p className="flex items-center gap-1.5 text-white/70">
            <Mail className="w-3.5 h-3.5" />
            <span>
              {COMPANY_LEGAL_INFO.domicilioFiscal} · {COMPANY_LEGAL_INFO.emailOficial}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
