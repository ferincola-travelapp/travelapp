'use client';

import React, { useEffect, useState, Suspense, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Home,
  Compass,
  MessageCircle,
  QrCode,
  Loader2,
  ShieldCheck,
  CreditCard,
  Clock,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const tripId = searchParams.get('tripId');
  const sig = searchParams.get('sig') || '';
  const paymentIdParam =
    searchParams.get('payment_id') ||
    searchParams.get('collection_id') ||
    '';
  const file =
    searchParams.get('file') ||
    searchParams.get('fileNumber') ||
    searchParams.get('resCode') ||
    searchParams.get('external_reference');
  const token = searchParams.get('t') || searchParams.get('token') || '';
  const typeParam = searchParams.get('type') || '';
  const isTravelCab =
    typeParam === 'travelcab' ||
    (Boolean(tripId) && typeParam !== 'experience' && typeParam !== 'lunaviajera' && !file);
  const isExperience =
    !isTravelCab &&
    (typeParam === 'experience' || typeParam === 'lunaviajera' || Boolean(file));

  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [verifiedPaid, setVerifiedPaid] = useState(false);
  const [tripData, setTripData] = useState<any>(null);
  const [experienceData, setExperienceData] = useState<any>(null);

  const verifyPayment = useCallback(async () => {
    try {
      if (isExperience && file) {
        const qs = new URLSearchParams({
          code: file,
          source: 'checkout',
        });
        if (token) qs.set('t', token);

        const resp = await fetch(`/api/experiences/reservations/public-lookup?${qs.toString()}`, {
          cache: 'no-store',
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.reservation) {
          setExperienceData(data.reservation);
          setVerifiedPaid(
            Number(data.reservation.paidAmount || 0) > 0 ||
              data.reservation.estado === 'Confirmada' ||
              data.reservation.estado === 'Señada'
          );
        }
      }

      if (isTravelCab && tripId && tripId !== 'landing') {
        const verifyQs = new URLSearchParams({ tripId });
        if (paymentIdParam) verifyQs.set('payment_id', paymentIdParam);
        if (sig) verifyQs.set('sig', sig);
        const verifyRes = await fetch(`/api/checkout/verify-trip-payment?${verifyQs.toString()}`, {
          cache: 'no-store',
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (verifyRes.ok && verifyData?.trip) {
          setTripData(verifyData.trip);
          setVerifiedPaid(Boolean(verifyData.paid));
        } else {
          setVerifiedPaid(false);
        }
      }
    } catch (err) {
      console.error('Error verificando pago:', err);
    } finally {
      setLoading(false);
      setRetrying(false);
    }
  }, [file, token, tripId, paymentIdParam, sig, isTravelCab, isExperience]);

  useEffect(() => {
    verifyPayment();
  }, [verifyPayment]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
      </div>
    );
  }

  if (isExperience) {
    const isLuna = typeParam === 'lunaviajera' || experienceData?.businessUnit === 'lunaviajera';
    const tourTitle = experienceData?.tourTitle || 'Excursión TravelApp Experience';
    const departureDate = experienceData?.departureDate || 'A coordinar con operaciones';
    const pickupOrigin = experienceData?.pickupOrigin || '';
    const currency = experienceData?.currency || 'ARS';
    const displayAmount = Number(
      experienceData?.paidAmount || experienceData?.totalPrice || 0
    );
    const balanceDue = Number(experienceData?.balanceDue || 0);
    const trackingHref = file
      ? `/mi-reserva/${encodeURIComponent(file)}${token ? `?t=${encodeURIComponent(token)}` : ''}`
      : '/mi-reserva';

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-4 sm:p-6 text-slate-800 font-sans">
        <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden flex flex-col gap-6 p-6 sm:p-8 animate-in zoom-in-95">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#009EE3] text-white flex items-center justify-center font-black">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <span className="text-xs font-black text-slate-900">
                  Mercado Pago · {isLuna ? 'Luna Viajera' : 'TravelApp Experience'}
                </span>
                <span className="text-[10px] text-slate-400 block font-bold">
                  Conciliación Automática en Tiempo Real
                </span>
              </div>
            </div>
            <span
              className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
                verifiedPaid
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {verifiedPaid ? 'Pago Aprobado' : 'En Verificación'}
            </span>
          </div>

          <div className="flex flex-col items-center text-center gap-3">
            <div
              className={`h-16 w-16 rounded-full flex items-center justify-center ${
                verifiedPaid ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
              }`}
            >
              {verifiedPaid ? <CheckCircle2 className="h-10 w-10" /> : <Clock className="h-10 w-10" />}
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">
                {verifiedPaid ? '¡Pago Recibido con Éxito!' : 'Verificando tu pago...'}
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-1">
                {verifiedPaid
                  ? 'Tu lugar ya está asegurado y nuestro equipo operativo coordinará tu horario de pick-up y guía.'
                  : 'Estamos confirmando la acreditación con Mercado Pago. Podés verificar nuevamente en unos segundos.'}
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
              <span className="font-bold text-slate-500">Código de Reserva:</span>
              <span className="font-mono font-black text-slate-900 bg-white px-2.5 py-0.5 rounded border border-slate-200">
                {file || 'EXP'}
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] uppercase font-black text-slate-400 tracking-wider block">
                Excursión Contratada
              </span>
              <p className="font-black text-slate-900 text-sm">{tourTitle}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
              <div>
                <span className="text-[10px] text-slate-400 font-bold block">Fecha de Salida:</span>
                <span className="font-bold text-slate-800">{departureDate}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block">Pasajeros:</span>
                <span className="font-bold text-slate-800">{experienceData?.paxCount || 1} pax</span>
              </div>
            </div>

            {pickupOrigin && (
              <div className="pt-1 border-t border-slate-200/60">
                <span className="text-[10px] text-slate-400 font-bold block">Punto de Pick-up:</span>
                <span className="font-bold text-slate-800">{pickupOrigin}</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="font-bold text-slate-700">Monto Acreditado:</span>
              <span className="font-black text-emerald-600 text-base">
                ${displayAmount.toLocaleString('es-AR')} {currency}
              </span>
            </div>

            {balanceDue > 0 && (
              <div className="flex justify-between items-center text-[11px] text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                <span className="font-bold">Saldo pendiente:</span>
                <span className="font-black">
                  ${balanceDue.toLocaleString('es-AR')} {currency}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {!verifiedPaid && (
              <button
                type="button"
                onClick={() => {
                  setRetrying(true);
                  verifyPayment();
                }}
                disabled={retrying}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
                <span>Reintentar Verificación</span>
              </button>
            )}

            <Link
              href={trackingHref}
              className="w-full py-3.5 bg-[#0071e3] hover:bg-[#0077ed] text-white rounded-2xl font-black text-xs text-center transition flex items-center justify-center gap-2 shadow-lg shadow-sky-600/20"
            >
              <QrCode className="h-4 w-4" />
              <span>Ver Mi Voucher QR y Seguimiento en Vivo</span>
            </Link>

            <a
              href={`https://wa.me/5493812000712?text=${encodeURIComponent(
                `¡Hola! Consulto por el pago en Mercado Pago de mi reserva ${file || ''} (${tourTitle}).`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs text-center transition flex items-center justify-center gap-2"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Escribir a Coordinación por WhatsApp</span>
            </a>

            <Link
              href={isLuna ? '/landing/lunaviajera' : '/landing/experience/marketplace'}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-bold text-xs text-center transition flex items-center justify-center gap-1.5"
            >
              <Compass className="h-4 w-4" />
              <span>Volver al Catálogo de Excursiones</span>
            </Link>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>TravelApp S.A.S. · CUIT 30-71922034-3</span>
          </div>
        </div>
      </div>
    );
  }

  const tripAmount = Number(tripData?.estimatedPrice ?? tripData?.price ?? 0);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-slate-800">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl border border-slate-100 flex flex-col items-center gap-6 text-center">
        <div
          className={`h-16 w-16 rounded-full flex items-center justify-center ${
            verifiedPaid ? 'bg-emerald-50 text-emerald-500' : 'bg-amber-50 text-amber-500'
          }`}
        >
          {verifiedPaid ? <CheckCircle2 className="h-10 w-10" /> : <Clock className="h-10 w-10" />}
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {verifiedPaid ? '¡Pago Confirmado!' : 'Verificando acreditación...'}
          </h1>
          <p className="text-sm text-slate-500 mt-2">
            {verifiedPaid
              ? 'Tu pago de viaje fue validado por Mercado Pago correctamente.'
              : 'Todavía estamos confirmando el pago con Mercado Pago. Si ya pagaste, aguardá unos segundos o tocá Reintentar.'}
          </p>
        </div>

        <div className="w-full bg-slate-50 rounded-2xl p-5 border border-slate-100 text-left text-xs text-slate-500 flex flex-col gap-3">
          <div className="flex justify-between border-b border-slate-200 pb-2">
            <span className="font-bold text-slate-700">Monto del Viaje:</span>
            <span className="font-bold text-emerald-600 text-sm">
              ${tripAmount.toLocaleString('es-AR')} ARS
            </span>
          </div>
          <div>
            <span className="font-bold text-slate-700">Transacción:</span> Mercado Pago
          </div>
          <div>
            <span className="font-bold text-slate-700">Viaje ID:</span> {tripId}
          </div>
          {tripData && (
            <>
              <div>
                <span className="font-bold text-slate-700">Origen:</span> {tripData.origin}
              </div>
              <div>
                <span className="font-bold text-slate-700">Destino:</span> {tripData.destination}
              </div>
              <div>
                <span className="font-bold text-slate-700">Pasajero:</span>{' '}
                {tripData.passengerName || tripData.userName}
              </div>
            </>
          )}
        </div>

        {!verifiedPaid && (
          <button
            type="button"
            onClick={() => {
              setRetrying(true);
              verifyPayment();
            }}
            disabled={retrying}
            className="w-full bg-amber-500 text-white font-bold py-3 rounded-2xl hover:bg-amber-600 transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
          >
            <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            <span>Reintentar Verificación con Mercado Pago</span>
          </button>
        )}

        <a
          href={`travelapp-client://trip-paid?tripId=${encodeURIComponent(tripId || '')}&paid=${verifiedPaid ? '1' : '0'}`}
          className="w-full bg-[#009EE3] text-white font-bold py-3.5 rounded-2xl shadow-lg hover:bg-[#0087c4] transition-all flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>
            {verifiedPaid
              ? 'Volver a TravelCab (Tu viaje ya está habilitado)'
              : 'Volver a la app TravelCab'}
          </span>
        </a>

        <button
          onClick={() => router.push('/')}
          className="w-full bg-slate-100 text-slate-600 font-bold py-3 rounded-2xl hover:bg-slate-200 transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
        >
          <Home className="h-4 w-4" />
          <span>Ir a la Web de TravelApp</span>
        </button>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950">
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
