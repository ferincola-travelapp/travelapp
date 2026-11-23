'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Calendar,
  Users,
  Compass,
  CreditCard,
  Printer,
  MessageCircle,
  ShieldCheck,
  QrCode,
  Loader2,
  AlertCircle,
  RefreshCw,
  UserCheck,
  Bus,
  Phone,
  Lock,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import {
  OPERATIONAL_STATUS_META,
  OperationalStatus,
  TimelineEventType,
} from '@/lib/experience-reservations';

interface PublicReservationData {
  reservationCode: string;
  businessUnit: 'experience_b2b' | 'lunaviajera' | 'travelapp';
  tourTitle: string;
  destination: string;
  departureDate: string;
  departureTime?: string;
  paxCount: number;
  passengerDisplayNames?: string[];
  pickupOrigin?: string;
  confirmedPickupTime?: string;
  pickupConfirmed?: boolean;
  coordinatorName?: string;
  coordinatorPhone?: string;
  vehicleLabel?: string;
  driverName?: string;
  estado: 'Presupuestada' | 'Señada' | 'Confirmada' | 'Cancelada';
  operationalStatus: OperationalStatus;
  currency: 'ARS' | 'USD';
  totalPrice: number;
  paidAmount: number;
  balanceDue: number;
  requestedAdvance?: number;
  expiresAt?: string | null;
  checkinStatus?: 'pending' | 'partial' | 'boarded' | 'no_show';
  boardedCount?: number;
  voucherCode?: string;
  canPayBalance?: boolean;
  publicTimeline?: Array<{
    id: string;
    timestamp: string;
    type: TimelineEventType;
    title: string;
    detail?: string;
  }>;
  updatedAt?: string;
}

const PROGRESS_STEPS = [
  { order: 1, title: 'Reserva Registrada', desc: 'Cupo ingresado' },
  { order: 2, title: 'Pago Acreditado', desc: 'Seña o pago total' },
  { order: 3, title: 'Pick-up & Guía', desc: 'Logística asignada' },
  { order: 4, title: 'Voucher Listo', desc: 'QR habilitado' },
  { order: 5, title: 'Embarque / En Curso', desc: 'Check-in realizado' },
];

export function PublicReservationTracker({
  code,
  initialToken = '',
  initialPhoneLast4 = '',
}: {
  code: string;
  initialToken?: string;
  initialPhoneLast4?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requiresVerification, setRequiresVerification] = useState(false);
  const [tourHint, setTourHint] = useState<string>('');
  const [phoneLast4Input, setPhoneLast4Input] = useState(initialPhoneLast4);
  const [verifiedPhoneLast4, setVerifiedPhoneLast4] = useState(initialPhoneLast4);
  const [reservation, setReservation] = useState<PublicReservationData | null>(null);
  const [payingBalance, setPayingBalance] = useState(false);

  const fetchReservation = useCallback(
    async (phone4Override?: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ code });
        if (initialToken) params.set('t', initialToken);
        const p4 = (phone4Override ?? verifiedPhoneLast4).replace(/\D/g, '').slice(-4);
        if (p4.length === 4) params.set('phoneLast4', p4);

        const resp = await fetch(`/api/experiences/reservations/public-lookup?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await resp.json().catch(() => ({}));

        if (resp.ok && data?.success && data?.reservation) {
          setReservation(data.reservation);
          setRequiresVerification(false);
          if (p4.length === 4) setVerifiedPhoneLast4(p4);
          return;
        }

        if (data?.requiresVerification) {
          setRequiresVerification(true);
          setTourHint(data.tourTitle || '');
          setError(phone4Override ? data.error || 'Los 4 dígitos no coinciden.' : null);
          return;
        }

        setError(data?.error || 'No pudimos encontrar tu reserva.');
      } catch {
        setError('Error de conexión al consultar tu reserva. Intentá nuevamente.');
      } finally {
        setLoading(false);
      }
    },
    [code, initialToken, verifiedPhoneLast4]
  );

  useEffect(() => {
    fetchReservation();
  }, [fetchReservation]);

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneLast4Input.replace(/\D/g, '').slice(-4);
    if (cleaned.length !== 4) {
      setError('Ingresá exactamente los últimos 4 dígitos de tu WhatsApp.');
      return;
    }
    fetchReservation(cleaned);
  };

  const handlePayRemaining = async () => {
    if (!reservation || payingBalance) return;
    setPayingBalance(true);
    try {
      const resp = await fetch('/api/experiences/reservations/public-pay-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: reservation.reservationCode,
          token: initialToken || undefined,
          phoneLast4: verifiedPhoneLast4 || undefined,
          originUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      const url = data?.checkoutUrl || data?.initPoint;
      if (resp.ok && url) {
        window.location.href = url;
        return;
      }
      alert(data?.error || 'No se pudo generar el enlace de Mercado Pago en este momento.');
    } catch {
      alert('Error de conexión al generar el pago con Mercado Pago.');
    } finally {
      setPayingBalance(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white gap-3">
        <Loader2 className="h-9 w-9 animate-spin text-sky-400" />
        <p className="text-sm font-medium text-slate-300">Consultando estado de tu reserva {code}...</p>
      </div>
    );
  }

  if (requiresVerification) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 block">
                Verificación de Privacidad · Ley 25.326
              </span>
              <h1 className="text-lg font-black text-slate-900">Reserva {code}</h1>
            </div>
          </div>

          {tourHint && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600">
              Excursión: <strong className="text-slate-900">{tourHint}</strong>
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Para proteger tus datos y mostrar tu Voucher QR con horario de pick-up, ingresá los{' '}
            <strong>últimos 4 dígitos del teléfono/WhatsApp</strong> registrado en la reserva.
          </p>

          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Últimos 4 dígitos de tu WhatsApp
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={phoneLast4Input}
                onChange={(e) => setPhoneLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Ej: 0712"
                className="w-full text-center tracking-[0.4em] font-mono text-xl font-black py-3 px-4 rounded-2xl border border-slate-300 text-slate-900 focus:outline-none focus:border-sky-600"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition cursor-pointer"
            >
              Ver Mi Voucher y Seguimiento
            </button>
          </form>

          <div className="pt-2 text-center">
            <Link
              href="/mi-reserva"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Buscar otro código
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !reservation) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900">Reserva no encontrada</h1>
            <p className="text-xs text-slate-500 mt-2">{error}</p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              href="/mi-reserva"
              className="w-full py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              Volver a Buscar Código
            </Link>
            <a
              href={`https://wa.me/5493812000712?text=${encodeURIComponent(
                `Hola TravelApp! Necesito ayuda para consultar mi reserva ${code}.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
            >
              Consultar por WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  const isLuna = reservation.businessUnit === 'lunaviajera';
  const brandLabel = isLuna ? 'Luna Viajera · Tucumán & NOA' : 'TravelApp Experience';
  const opMeta =
    OPERATIONAL_STATUS_META[reservation.operationalStatus] ||
    OPERATIONAL_STATUS_META.pendiente_pago;
  const currentStepOrder = opMeta.stepOrder;
  const isCancelled =
    reservation.estado === 'Cancelada' || reservation.operationalStatus === 'cancelada';

  const qrContent =
    typeof window !== 'undefined'
      ? `${window.location.origin}/mi-reserva/${encodeURIComponent(reservation.reservationCode)}`
      : `TRAVELAPP:${reservation.reservationCode}`;

  const whatsappHelpUrl = `https://wa.me/5493812000712?text=${encodeURIComponent(
    `¡Hola ${brandLabel}! Tengo una consulta sobre mi reserva ${reservation.reservationCode} (${reservation.tourTitle}).`
  )}`;

  return (
    <div className="min-h-screen bg-slate-950 py-6 sm:py-10 px-4 text-slate-800">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* TOP BAR (oculto al imprimir) */}
        <div className="flex items-center justify-between text-white print:hidden">
          <Link
            href={isLuna ? '/landing/lunaviajera' : '/landing/experience'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a {isLuna ? 'Luna Viajera' : 'TravelApp Experience'}
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchReservation()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir / PDF
            </button>
          </div>
        </div>

        {/* TARJETA PRINCIPAL DE VOUCHER & SEGUIMIENTO */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
          {/* CABECERA */}
          <div
            className={`p-6 sm:p-8 text-white ${
              isLuna
                ? 'bg-gradient-to-br from-[#0A2E20] via-[#0B3324] to-[#134e37]'
                : 'bg-gradient-to-br from-[#0a192f] via-[#0f294d] to-[#0071e3]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[11px] font-bold uppercase tracking-wider mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{brandLabel} · Voucher Oficial</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                  {reservation.tourTitle}
                </h1>
                <p className="text-xs sm:text-sm text-white/80 mt-1 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span>{reservation.destination || 'Norte Argentino'}</span>
                </p>
              </div>

              <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/70 block">
                  Código de Reserva
                </span>
                <span className="font-mono text-xl font-black tracking-wider">
                  {reservation.reservationCode}
                </span>
                <span
                  className={`mt-1.5 inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black border ${opMeta.badgeClass}`}
                >
                  {opMeta.shortLabel}
                </span>
              </div>
            </div>

            {/* BARRA DE PROGRESO OPERATIVO EN VIVO */}
            {!isCancelled && (
              <div className="mt-6 pt-6 border-t border-white/15">
                <div className="grid grid-cols-5 gap-2">
                  {PROGRESS_STEPS.map((step) => {
                    const done = currentStepOrder >= step.order;
                    const active = currentStepOrder === step.order;
                    return (
                      <div key={step.order} className="text-center">
                        <div
                          className={`mx-auto h-7 w-7 rounded-full flex items-center justify-center text-xs font-black transition ${
                            done
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/15 text-white/60'
                          } ${active ? 'ring-4 ring-emerald-400/35' : ''}`}
                        >
                          {done ? <CheckCircle2 className="h-4 w-4" /> : step.order}
                        </div>
                        <p className="text-[10px] sm:text-[11px] font-bold mt-1.5 leading-tight text-white">
                          {step.title}
                        </p>
                        <p className="text-[9px] text-white/65 hidden sm:block">{step.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* CUERPO DEL VOUCHER */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* ALERTA DE CANCELACIÓN O SALDO PENDIENTE */}
            {isCancelled ? (
              <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs text-red-800">
                  <strong className="block text-sm font-black">Esta reserva fue cancelada</strong>
                  Si necesitás reprogramar o tenés consultas sobre un reintegro, escribinos por WhatsApp con tu código{' '}
                  <strong className="font-mono">{reservation.reservationCode}</strong>.
                </div>
              </div>
            ) : reservation.canPayBalance && reservation.balanceDue > 0 ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-900">
                    <Clock className="h-4 w-4 text-amber-600" />
                    {reservation.paidAmount > 0
                      ? 'Tenés un saldo pendiente de pago'
                      : 'Tu cupo está reservado — Pendiente de pago'}
                  </span>
                  <p className="text-xs text-amber-800">
                    Saldo pendiente:{' '}
                    <strong className="text-sm font-black">
                      ${reservation.balanceDue.toLocaleString('es-AR')} {reservation.currency}
                    </strong>
                    {reservation.expiresAt && reservation.paidAmount === 0 && (
                      <>
                        {' '}
                        · Vence el{' '}
                        <strong>{new Date(reservation.expiresAt).toLocaleString('es-AR')}</strong>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handlePayRemaining}
                  disabled={payingBalance}
                  className="px-5 py-3 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition shrink-0 cursor-pointer disabled:opacity-60 print:hidden"
                >
                  {payingBalance ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" />
                  )}
                  <span>
                    {payingBalance
                      ? 'Conectando...'
                      : reservation.paidAmount === 0 &&
                        reservation.requestedAdvance &&
                        reservation.requestedAdvance < reservation.balanceDue
                      ? `Abonar Seña ($${reservation.requestedAdvance.toLocaleString('es-AR')})`
                      : 'Abonar con Mercado Pago'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
                <div className="text-xs text-emerald-900">
                  <strong className="font-black">Pago acreditado al 100%.</strong> Tu lugar en la
                  excursión está confirmado.
                </div>
              </div>
            )}

            {/* BLOQUE LOGÍSTICO PRINCIPAL: FECHA + PICK-UP + GUÍA/MÓVIL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Fecha y Punto de Pick-up
                </span>
                <div className="flex items-start gap-2.5">
                  <Calendar className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">Fecha de salida</span>
                    <strong className="text-slate-900 text-sm">
                      {reservation.departureDate || 'A coordinar'}
                    </strong>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">Lugar de retiro (Pick-up)</span>
                    <strong className="text-slate-900">
                      {reservation.pickupOrigin || 'A confirmar'}
                    </strong>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">Horario confirmado de pick-up</span>
                    {reservation.confirmedPickupTime ? (
                      <span className="inline-flex items-center gap-1.5 font-black text-emerald-700 text-sm">
                        {reservation.confirmedPickupTime}
                        {reservation.pickupConfirmed && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Confirmado
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold">
                        En coordinación (te avisaremos por WhatsApp antes de la salida)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Coordinación &amp; Unidad Asignada
                </span>
                <div className="flex items-start gap-2.5">
                  <UserCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">Guía / Coordinador</span>
                    <strong className="text-slate-900">
                      {reservation.coordinatorName || 'A asignar por operaciones'}
                    </strong>
                    {reservation.coordinatorPhone && (
                      <span className="block text-slate-500 font-mono text-[11px] mt-0.5">
                        <Phone className="h-3 w-3 inline mr-1" />
                        {reservation.coordinatorPhone}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Bus className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">Vehículo / Transporte</span>
                    <strong className="text-slate-900">
                      {reservation.vehicleLabel || 'Unidad habilitada TravelApp / Luna Viajera'}
                    </strong>
                    {reservation.driverName && (
                      <span className="block text-slate-500 text-[11px]">
                        Chofer: {reservation.driverName}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Users className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="text-slate-500 block">
                      Pasajeros ({reservation.paxCount}) · Embarque: {reservation.boardedCount || 0}/
                      {reservation.paxCount}
                    </span>
                    <strong className="text-slate-900">
                      {(reservation.passengerDisplayNames || []).join(' · ') || `${reservation.paxCount} pasajeros`}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* RESUMEN FINANCIERO + QR DE EMBARQUE */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              <div className="md:col-span-2 rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col justify-between space-y-3 text-xs">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Resumen Económico
                </span>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total de la excursión ({reservation.paxCount} pax)</span>
                    <span className="font-bold text-slate-900">
                      ${reservation.totalPrice.toLocaleString('es-AR')} {reservation.currency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total acreditado</span>
                    <span className="font-black text-emerald-700">
                      ${reservation.paidAmount.toLocaleString('es-AR')} {reservation.currency}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <span className="font-bold text-slate-700">Saldo pendiente</span>
                    <span
                      className={`font-black text-sm ${
                        reservation.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      ${reservation.balanceDue.toLocaleString('es-AR')} {reservation.currency}
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400">
                  Operado por TravelApp S.A.S. (CUIT 30-71922034-3) · Perú 1961, Yerba Buena, Tucumán.
                </p>
              </div>

              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col items-center justify-center text-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  <QrCode className="h-3.5 w-3.5" />
                  Pase QR de Embarque
                </span>
                <div className="bg-white p-2 rounded-xl border border-emerald-200 shadow-xs">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                      qrContent
                    )}`}
                    alt={`QR Voucher ${reservation.reservationCode}`}
                    className="w-28 h-28 object-contain"
                  />
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-900">
                  {reservation.voucherCode || reservation.reservationCode}
                </span>
              </div>
            </div>

            {/* LÍNEA DE TIEMPO PÚBLICA (TRAZABILIDAD PARA EL PASAJERO) */}
            {reservation.publicTimeline && reservation.publicTimeline.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Compass className="h-4 w-4 text-sky-600" />
                  Historial &amp; Seguimiento de tu Reserva
                </h2>
                <div className="space-y-2.5">
                  {[...reservation.publicTimeline].reverse().map((evt) => (
                    <div
                      key={evt.id}
                      className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs"
                    >
                      <div className="h-2.5 w-2.5 rounded-full bg-sky-500 mt-1 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{evt.title}</span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(evt.timestamp).toLocaleString('es-AR')}
                          </span>
                        </div>
                        {evt.detail && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{evt.detail}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ACCIONES DE CONTACTO */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 print:hidden">
              <a
                href={whatsappHelpUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-3.5 px-5 rounded-2xl bg-[#25D366] hover:bg-[#20ba5a] text-white font-black text-xs flex items-center justify-center gap-2 transition shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                Hablar con Coordinación por WhatsApp
              </a>
              <Link
                href="/mi-reserva"
                className="py-3.5 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs text-center transition"
              >
                Consultar Otra Reserva
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
