'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Car,
  Star,
  CreditCard,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileText,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';

interface PublicDriverCard {
  id: string;
  name: string;
  photoUrl: string;
  vehicleBrand: string;
  vehiclePlate: string;
  vehicleColor: string;
  vehiclePhotoUrl: string;
  rating: number;
  isActive: boolean;
  mpConnected: boolean;
}

const QUICK_AMOUNTS = [2000, 3000, 5000, 10000];

export default function QrDriverPayPage({
  params,
}: {
  params: Promise<{ driverId: string }>;
}) {
  const { driverId } = use(params);
  const [driver, setDriver] = useState<PublicDriverCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [amountInput, setAmountInput] = useState<string>('');
  const [passengerName, setPassengerName] = useState<string>('');
  const [passengerEmail, setPassengerEmail] = useState<string>('');
  const [concept, setConcept] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [paymentResult, setPaymentResult] = useState<{
    status: 'checking' | 'paid' | 'pending' | 'failure';
    tripId?: string;
    paymentId?: string;
    amount?: number;
  } | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const res = await fetch(
          `/api/checkout/qr-pay?driverId=${encodeURIComponent(driverId)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok || !data?.driver) {
          setError(data?.error || 'Conductor no encontrado o código QR inválido.');
        } else {
          setDriver(data.driver);
        }
      } catch {
        if (active) setError('No pudimos conectar con TravelCab. Verificá tu conexión.');
      } finally {
        if (active) setLoading(false);
      }

      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        const qStatus = (sp.get('status') || '').toLowerCase();
        const qTripId = sp.get('tripId') || '';
        const qSig = sp.get('sig') || '';
        const qPaymentId = sp.get('payment_id') || sp.get('collection_id') || '';

        if (qStatus === 'failure') {
          if (active) setPaymentResult({ status: 'failure', tripId: qTripId });
          return;
        }

        if ((qStatus === 'success' || qStatus === 'pending' || qPaymentId) && qTripId) {
          if (active) setPaymentResult({ status: 'checking', tripId: qTripId });
          try {
            const vParams = new URLSearchParams({ tripId: qTripId });
            if (qPaymentId) vParams.set('payment_id', qPaymentId);
            if (qSig) vParams.set('sig', qSig);
            const vRes = await fetch(`/api/checkout/verify-trip-payment?${vParams.toString()}`);
            const vData = await vRes.json().catch(() => ({}));
            if (!active) return;

            if (vData?.paid) {
              setPaymentResult({
                status: 'paid',
                tripId: qTripId,
                paymentId: vData.paymentId || qPaymentId,
                amount: Number(vData.trip?.price || 0),
              });
            } else {
              setPaymentResult({
                status: qStatus === 'pending' ? 'pending' : 'checking',
                tripId: qTripId,
                paymentId: qPaymentId,
              });
            }
          } catch {
            if (active) {
              setPaymentResult({ status: 'pending', tripId: qTripId, paymentId: qPaymentId });
            }
          }
        }
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [driverId]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const parsedAmount = Math.round(Number(amountInput.replace(/[^\d]/g, '')));
    if (!parsedAmount || parsedAmount < 100 || parsedAmount > 500000) {
      setSubmitError('Ingresá un importe válido entre $100 y $500.000 ARS.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout/qr-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId,
          amount: parsedAmount,
          passengerName: passengerName.trim(),
          passengerEmail: passengerEmail.trim(),
          concept: concept.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.initPoint) {
        setSubmitError(data?.error || 'No se pudo iniciar el cobro en Mercado Pago.');
        setSubmitting(false);
        return;
      }

      window.location.href = data.initPoint;
    } catch {
      setSubmitError('Error de conexión al generar el pago.');
      setSubmitting(false);
    }
  };

  const resetForNewPayment = () => {
    setPaymentResult(null);
    setAmountInput('');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/pagar/${encodeURIComponent(driverId)}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 animate-spin text-[#0A2A5B]" />
        <p className="text-sm font-bold text-[#0A2A5B]">Verificando móvil TravelCab...</p>
      </div>
    );
  }

  if (error || !driver) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-lg space-y-4">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-xl font-black text-[#0A2A5B]">Unidad no disponible</h1>
          <p className="text-sm text-slate-600">{error || 'No encontramos este conductor.'}</p>
          <Link
            href="/landing/travelcab"
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#0A2A5B] text-white font-bold text-sm"
          >
            Ir a TravelCab
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  const parsedPreview = Math.round(Number(amountInput.replace(/[^\d]/g, '') || 0));

  return (
    <div className="min-h-screen bg-[#f4f6f9] py-6 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Cabecera TravelCab */}
        <div className="bg-[#0A2A5B] text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/favicom.png"
              alt="TravelCab"
              className="w-10 h-10 rounded-xl bg-white p-1 object-contain"
            />
            <div>
              <div className="text-lg font-black tracking-wide leading-tight">
                TRAVEL<span className="text-[#FF5A19]">CAB</span>
              </div>
              <p className="text-[11px] text-blue-200 font-semibold">
                Pago Directo en Unidad
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verificado
          </span>
        </div>

        {/* Estado post-pago si vuelve de Mercado Pago */}
        {paymentResult && paymentResult.status === 'paid' && (
          <div className="p-6 space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#0A2A5B]">¡Pago Acreditado!</h1>
              <p className="text-xs text-slate-500 mt-1">
                Tu pago a <strong>{driver.name}</strong> fue aprobado correctamente.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 text-left space-y-2 text-xs">
              {paymentResult.amount ? (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Importe abonado</span>
                  <span className="font-black text-[#0A2A5B]">
                    ${paymentResult.amount.toLocaleString('es-AR')} ARS
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Móvil</span>
                <span className="font-bold text-slate-800">
                  {driver.vehicleBrand} {driver.vehiclePlate ? `· ${driver.vehiclePlate}` : ''}
                </span>
              </div>
              {paymentResult.paymentId && (
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Operación MP</span>
                  <span className="font-mono font-bold text-slate-700">#{paymentResult.paymentId}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {paymentResult.tripId && (
                <Link
                  href={`/recibo/trip_${encodeURIComponent(paymentResult.tripId)}`}
                  target="_blank"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-[#0A2A5B] hover:bg-[#071f45] text-white font-bold text-sm transition-colors"
                >
                  <FileText className="w-4 h-4" />
                  <span>Ver / Imprimir Comprobante</span>
                </Link>
              )}
              <button
                type="button"
                onClick={resetForNewPayment}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Realizar otro pago</span>
              </button>
            </div>
          </div>
        )}

        {paymentResult && paymentResult.status !== 'paid' && (
          <div className="p-6 space-y-4 text-center">
            {paymentResult.status === 'failure' ? (
              <>
                <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
                <h2 className="text-lg font-black text-[#0A2A5B]">El pago no se completó</h2>
                <p className="text-xs text-slate-600">
                  Podés reintentar el pago con otro medio dentro de Mercado Pago.
                </p>
              </>
            ) : (
              <>
                <Loader2 className="w-10 h-10 animate-spin text-[#009EE3] mx-auto" />
                <h2 className="text-lg font-black text-[#0A2A5B]">Confirmando acreditación...</h2>
                <p className="text-xs text-slate-600">
                  Si ya completaste el pago en Mercado Pago, aguardá unos segundos o verificá el estado en tu app.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={resetForNewPayment}
              className="w-full py-3 rounded-2xl bg-[#FF5A19] text-white font-bold text-sm cursor-pointer"
            >
              Volver al formulario de pago
            </button>
          </div>
        )}

        {/* Formulario principal */}
        {!paymentResult && (
          <div className="p-6 space-y-5">
            {/* Tarjeta del conductor y vehículo */}
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-3.5">
                {driver.photoUrl ? (
                  <img
                    src={driver.photoUrl}
                    alt={driver.name}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[#0A2A5B] text-white font-black text-lg flex items-center justify-center shrink-0">
                    {driver.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Conductor Habilitado
                  </p>
                  <h1 className="text-base font-black text-[#0A2A5B] truncate">
                    {driver.name}
                  </h1>
                  <div className="flex items-center gap-2 mt-0.5 text-xs font-bold text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{driver.rating.toFixed(1)}</span>
                    {driver.mpConnected && (
                      <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                        Cobro Directo Split
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2.5 border-t border-slate-200/80">
                {driver.vehiclePhotoUrl ? (
                  <img
                    src={driver.vehiclePhotoUrl}
                    alt={driver.vehicleBrand}
                    className="w-16 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-16 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    <Car className="w-5 h-5 text-[#0A2A5B]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-slate-800 truncate">
                    {driver.vehicleBrand}
                    {driver.vehicleColor ? ` · ${driver.vehicleColor}` : ''}
                  </p>
                  {driver.vehiclePlate && (
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-white border border-slate-300 font-mono text-xs font-black text-[#0A2A5B] tracking-wider">
                      {driver.vehiclePlate}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!driver.isActive ? (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-center text-xs font-semibold text-rose-700">
                Este conductor no se encuentra activo para recibir cobros en este momento.
              </div>
            ) : (
              <form onSubmit={handlePay} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#0A2A5B] mb-1.5">
                    Importe del viaje (ARS)
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-400">
                      $
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={100}
                      max={500000}
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0"
                      className="w-full pl-10 pr-14 py-3.5 rounded-2xl border-2 border-slate-200 focus:border-[#009EE3] outline-none text-2xl font-black text-[#0A2A5B] bg-white"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      ARS
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 mt-2.5">
                    {QUICK_AMOUNTS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmountInput(String(val))}
                        className={`py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                          parsedPreview === val
                            ? 'bg-[#0A2A5B] text-white border-[#0A2A5B]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        ${val.toLocaleString('es-AR')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Tu email (opcional, para enviarte el comprobante)
                    </label>
                    <input
                      type="email"
                      value={passengerEmail}
                      onChange={(e) => setPassengerEmail(e.target.value)}
                      placeholder="tu@email.com"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-[#0A2A5B]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Tu nombre (opcional)
                      </label>
                      <input
                        type="text"
                        value={passengerName}
                        onChange={(e) => setPassengerName(e.target.value)}
                        placeholder="Ej: Lucas"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0A2A5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Trayecto (opcional)
                      </label>
                      <input
                        type="text"
                        value={concept}
                        onChange={(e) => setConcept(e.target.value)}
                        placeholder="Ej: Centro a Yerba Buena"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0A2A5B]"
                      />
                    </div>
                  </div>
                </div>

                {submitError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black text-sm shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Conectando con Mercado Pago...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {parsedPreview >= 100
                          ? `Pagar $${parsedPreview.toLocaleString('es-AR')} con Mercado Pago`
                          : 'Pagar con Mercado Pago'}
                      </span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="bg-slate-50 border-t border-slate-100 px-6 py-3 text-center text-[10px] text-slate-400 font-semibold">
          Procesado por TravelApp S.A.S. (CUIT 30-71922034-3) · Pago protegido por Mercado Pago
        </div>
      </div>
    </div>
  );
}
