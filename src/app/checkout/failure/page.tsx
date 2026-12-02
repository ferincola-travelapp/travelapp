'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, CreditCard, MessageCircle, Loader2, QrCode, Smartphone } from 'lucide-react';

function CheckoutFailureContent() {
  const searchParams = useSearchParams();
  const tripId = searchParams.get('tripId') || '';
  const typeParam = searchParams.get('type') || '';
  const isTravelCab = typeParam === 'travelcab' || Boolean(tripId);
  const file =
    searchParams.get('file') || searchParams.get('external_reference') || '';
  const token = searchParams.get('t') || searchParams.get('token') || '';
  const [retrying, setRetrying] = useState(false);

  const trackingHref = file
    ? `/mi-reserva/${encodeURIComponent(file)}${token ? `?t=${encodeURIComponent(token)}` : ''}`
    : '/mi-reserva';

  const handleRetryPayment = async () => {
    if (!file || retrying) return;
    setRetrying(true);
    try {
      const resp = await fetch('/api/experiences/reservations/public-pay-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: file,
          token: token || undefined,
          originUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      const url = data?.checkoutUrl || data?.initPoint;
      if (resp.ok && url) {
        window.location.href = url;
        return;
      }
      window.location.href = trackingHref;
    } catch {
      window.location.href = trackingHref;
    } finally {
      setRetrying(false);
    }
  };

  if (isTravelCab) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-7 sm:p-8 text-center space-y-5">
          <div className="h-16 w-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-9 w-9" />
          </div>
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black uppercase tracking-wider mb-2">
              TravelCab · Pago No Completado
            </span>
            <h1 className="text-2xl font-black text-slate-900">El pago en Mercado Pago fue rechazado</h1>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Volvé a la app de TravelCab para reintentar el pago de tu viaje{' '}
              <strong className="font-mono text-slate-900">{tripId}</strong> o elegir otro medio.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <a
              href={`travelapp-client://trip-payment-failed?tripId=${encodeURIComponent(tripId)}`}
              className="w-full py-3.5 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black text-xs flex items-center justify-center gap-2 transition"
            >
              <Smartphone className="h-4 w-4" />
              <span>Volver a TravelCab</span>
            </a>
            <a
              href={`https://wa.me/5493812000712?text=${encodeURIComponent(
                `Hola! Tuve un problema al abonar mi viaje TravelCab ${tripId} con Mercado Pago.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Pedir Ayuda por WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-7 sm:p-8 text-center space-y-5">
        <div className="h-16 w-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle className="h-9 w-9" />
        </div>

        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black uppercase tracking-wider mb-2">
            Pago No Completado
          </span>
          <h1 className="text-2xl font-black text-slate-900">El pago no pudo procesarse</h1>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            No te preocupes: tu reserva{' '}
            <strong className="font-mono text-slate-900">{file || ''}</strong> sigue guardada bajo
            tu plazo Time-to-Pay. Podés reintentar con otro medio de pago en Mercado Pago o pedirnos
            asistencia.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {file && token && (
            <button
              type="button"
              onClick={handleRetryPayment}
              disabled={retrying}
              className="w-full py-3.5 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {retrying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              <span>Reintentar Pago con Mercado Pago</span>
            </button>
          )}

          <Link
            href={trackingHref}
            className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <QrCode className="h-4 w-4" />
            <span>Ir a Mi Reserva</span>
          </Link>

          <a
            href={`https://wa.me/5493812000712?text=${encodeURIComponent(
              `Hola! Tuve un problema al abonar mi reserva ${file} con Mercado Pago. ¿Me ayudan a completarla?`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Pedir Ayuda por WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutFailurePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-rose-400" />
        </div>
      }
    >
      <CheckoutFailureContent />
    </Suspense>
  );
}
