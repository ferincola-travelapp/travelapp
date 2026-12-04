'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  User,
  Mail,
  Phone,
  MapPin,
  CheckCircle2,
  Loader2,
  Send,
  AlertCircle,
} from 'lucide-react';

export function SupervisorOnboardingForm() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<{
    message: string;
    referralCode?: string;
    alreadyActive?: boolean;
    submittedEmail: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 3) {
      setErrorMsg('Ingresá tu nombre y apellido completo.');
      return;
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMsg('Ingresá un correo electrónico válido.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg('Ingresá un número de teléfono o WhatsApp válido.');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg('Ingresá tu domicilio completo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/hr/supervisor-onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          address: cleanAddress,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'No pudimos registrar tu solicitud. Intentá nuevamente.');
        return;
      }

      setResult({
        message:
          data.message ||
          'Solicitud recibida por RRHH. Quedó pendiente de habilitación.',
        referralCode: data.referralCode,
        alreadyActive: Boolean(data.alreadyActive),
        submittedEmail: cleanEmail,
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setAddress('');
    } catch {
      setErrorMsg('Error de conexión al enviar la solicitud. Verificá tu red.');
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl shadow-slate-200/80 border-2 border-emerald-200 space-y-4 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold uppercase tracking-wider">
            {result.alreadyActive ? 'Supervisor Habilitado' : 'Pendiente de Habilitación por RRHH'}
          </span>
          <h3 className="text-xl font-black text-[#0a2a5b]">
            {result.alreadyActive ? 'Tu cuenta ya está activa' : '¡Solicitud Enviada a RRHH!'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            {result.message}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5 max-w-md mx-auto">
          <p>
            Correo registrado: <strong className="text-[#0a2a5b]">{result.submittedEmail}</strong>
          </p>
          {result.referralCode && (
            <p>
              Código asignado:{' '}
              <strong className="font-mono text-[#0a2a5b] bg-white px-2 py-0.5 rounded border border-slate-200">
                {result.referralCode}
              </strong>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setResult(null)}
          className="text-xs font-bold text-sky-700 hover:text-[#0a2a5b] underline cursor-pointer"
        >
          Cargar otra solicitud
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl shadow-slate-200/80 border border-slate-200/90 space-y-5">
      <div className="flex items-start gap-3.5 border-b border-slate-100 pb-4">
        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 shrink-0">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 mb-1">
            Onboarding Básico • Concorde 360 RRHH
          </span>
          <h2 className="text-lg sm:text-xl font-black text-[#0a2a5b]">
            Solicitud de Alta como Supervisor de Flota
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Completá tus datos básicos para que RRHH evalúe y habilite tu acceso en Concorde 360.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0a2a5b]">
              Nombre y Apellido
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej: Juan Pérez"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0a2a5b] text-sm font-medium text-slate-800 outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0a2a5b]">
              Correo Electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0a2a5b] text-sm font-medium text-slate-800 outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0a2a5b]">
              Teléfono / WhatsApp
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+54 9 381 ..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0a2a5b] text-sm font-medium text-slate-800 outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#0a2a5b]">
              Domicilio
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, número, localidad"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0a2a5b] text-sm font-medium text-slate-800 outline-none transition"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#0B192C] to-[#0284C7] hover:from-[#132946] hover:to-[#0369A1] text-white font-extrabold text-sm shadow-lg shadow-sky-900/20 transition-all cursor-pointer disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Enviando solicitud a RRHH...</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Enviar Solicitud de Alta a RRHH</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
