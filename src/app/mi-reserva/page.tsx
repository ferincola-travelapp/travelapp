'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Compass, Search, ShieldCheck, ArrowRight, MessageCircle, QrCode } from 'lucide-react';

export default function MiReservaLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanLast4 = phoneLast4.replace(/\D/g, '').slice(-4);
    if (!cleanCode) return;
    const qs = cleanLast4.length === 4 ? `?p4=${encodeURIComponent(cleanLast4)}` : '';
    router.push(`/mi-reserva/${encodeURIComponent(cleanCode)}${qs}`);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-gradient-to-br from-[#0a192f] via-[#0f294d] to-[#0071e3] p-7 text-white text-center space-y-2">
          <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center mx-auto">
            <QrCode className="h-6 w-6 text-sky-300" />
          </div>
          <h1 className="text-2xl font-black tracking-tight">Seguimiento de Mi Reserva</h1>
          <p className="text-xs text-white/80">
            Consultá en tiempo real el estado de tu excursión, horario de pick-up, guía asignado y tu Voucher QR.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Código de Reserva *
            </label>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ej: EXP-482910 o LV-956088"
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-300 font-mono font-bold text-sm text-slate-900 uppercase focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Últimos 4 dígitos de tu WhatsApp *
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              required
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Ej: 0712"
              className="w-full py-3 px-4 rounded-2xl border border-slate-300 font-mono font-bold text-sm text-slate-900 tracking-[0.25em] focus:outline-none focus:border-sky-600"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#0071e3] hover:bg-[#0077ed] text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
          >
            <span>Consultar Mi Reserva</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              TravelApp S.A.S.
            </span>
            <a
              href="https://wa.me/5493812000712?text=Hola!%20No%20recuerdo%20mi%20c%C3%B3digo%20de%20reserva."
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              ¿Olvidaste tu código?
            </a>
          </div>
        </form>
      </div>

      <div className="mt-6 flex items-center gap-4 text-xs text-slate-400">
        <Link href="/landing/experience" className="hover:text-white inline-flex items-center gap-1">
          <Compass className="h-3.5 w-3.5" /> TravelApp Experience
        </Link>
        <span>·</span>
        <Link href="/landing/lunaviajera" className="hover:text-white">
          Luna Viajera
        </Link>
      </div>
    </div>
  );
}
