'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Clock, QrCode, MessageCircle, Loader2, Compass, Smartphone } from 'lucide-react';

function CheckoutPendingContent() {
  const searchParams = useSearchParams();
  const tripId = searchParams.get('tripId') || '';
  const typeParam = searchParams.get('type') || '';
  const isTravelCab = typeParam === 'travelcab' || Boolean(tripId);
  const file =
    searchParams.get('file') || searchParams.get('external_reference') || '';
  const token = searchParams.get('t') || searchParams.get('token') || '';

  const trackingHref = file
    ? `/mi-reserva/${encodeURIComponent(file)}${token ? `?t=${encodeURIComponent(token)}` : ''}`
    : '/mi-reserva';

  if (isTravelCab) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-7 sm:p-8 text-center space-y-5">
          <div className="h-16 w-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Clock className="h-9 w-9" />
          </div>
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider mb-2">
              TravelCab · Pago Pendiente
            </span>
            <h1 className="text-2xl font-black text-slate-900">Tu pago está en proceso</h1>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Apenas Mercado Pago acredite la operación para tu viaje{' '}
              <strong className="font-mono text-slate-900">{tripId}</strong>, la app lo habilitará
              automáticamente.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <a
              href={`travelapp-client://trip-payment-pending?tripId=${encodeURIComponent(tripId)}`}
              className="w-full py-3.5 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black text-xs flex items-center justify-center gap-2 transition"
            >
              <Smartphone className="h-4 w-4" />
              <span>Volver a TravelCab</span>
            </a>
            <a
              href={`https://wa.me/5493812000712?text=${encodeURIComponent(
                `Hola! Mi pago de Mercado Pago para el viaje TravelCab ${tripId} figura pendiente.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Consultar por WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-7 sm:p-8 text-center space-y-5">
        <div className="h-16 w-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <Clock className="h-9 w-9" />
        </div>

        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider mb-2">
            Pago en Proceso · Mercado Pago
          </span>
          <h1 className="text-2xl font-black text-slate-900">Tu pago está pendiente de acreditación</h1>
          <p className="text-xs text-slate-500 mt-2 leading-relaxed">
            Tu lugar quedó reservado con el código{' '}
            <strong className="font-mono text-slate-900">{file || 'registrado'}</strong>. En cuanto
            Mercado Pago confirme la acreditación, tu reserva pasará automáticamente a{' '}
            <strong>Confirmada</strong>.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <Link
            href={trackingHref}
            className="w-full py-3.5 rounded-2xl bg-[#0071e3] hover:bg-[#0077ed] text-white font-black text-xs flex items-center justify-center gap-2 transition"
          >
            <QrCode className="h-4 w-4" />
            <span>Seguir el Estado de Mi Reserva</span>
          </Link>

          <a
            href={`https://wa.me/5493812000712?text=${encodeURIComponent(
              `Hola! Mi pago de Mercado Pago para la reserva ${file} figura pendiente. ¿Me ayudan a verificarlo?`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Consultar por WhatsApp</span>
          </a>

          <Link
            href="/landing/experience"
            className="w-full py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Compass className="h-4 w-4" />
            <span>Volver a TravelApp Experience</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPendingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
        </div>
      }
    >
      <CheckoutPendingContent />
    </Suspense>
  );
}
