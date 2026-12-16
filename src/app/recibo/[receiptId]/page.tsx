'use client';

import React, { useEffect, useState, use } from 'react';
import { Printer, CheckCircle2, MapPin, Navigation, Car, Loader2, AlertCircle } from 'lucide-react';

interface PublicReceipt {
  id: string;
  receiptNumber: string;
  tripId: string;
  formattedDate: string;
  passengerName: string;
  origin: string;
  destination: string;
  driverName: string;
  vehiclePlate: string;
  paymentMethod: string;
  distanceKm: number;
  durationMinutes: number;
  amount: number;
  currency: string;
  status: string;
}

export default function PublicReceiptPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = use(params);
  const [receipt, setReceipt] = useState<PublicReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/receipt/${encodeURIComponent(receiptId)}`);
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.receipt) {
          setError(data?.error || 'No se encontró el comprobante solicitado.');
        } else {
          setReceipt(data.receipt);
        }
      } catch {
        if (active) setError('Error de conexión al cargar el comprobante.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [receiptId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center gap-2 text-sm font-semibold text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-[#0a2a5b]" />
        <span>Cargando comprobante oficial...</span>
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-lg font-extrabold text-[#0a2a5b] mb-1">Comprobante no disponible</h1>
          <p className="text-xs text-slate-500">{error || 'Verificá el enlace recibido.'}</p>
        </div>
      </div>
    );
  }

  const formattedTotal = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(receipt.amount);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-8 px-4 print:p-0 flex flex-col items-center">
      {/* Barra no imprimible */}
      <div className="w-full max-w-xl mb-4 flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-xs print:hidden">
        <span className="text-xs font-bold text-[#0a2a5b]">
          Comprobante Digital {receipt.receiptNumber}
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a2a5b] hover:bg-[#071f45] px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir / Guardar PDF</span>
        </button>
      </div>

      {/* Documento Comprobante */}
      <div className="w-full max-w-xl bg-white border border-slate-200 print:border-slate-300 rounded-3xl overflow-hidden shadow-lg print:shadow-none">
        {/* Cabecera */}
        <div className="bg-[#0A2A5B] text-white px-7 py-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-2xl font-extrabold tracking-wider">
              TRAVEL<span className="text-[#FF5A19]">CAB</span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Comprobante de Traslado · TravelApp S.A.S. (CUIT 30-71922034-3)
            </p>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
              {receipt.receiptNumber}
            </span>
            <p className="text-[11px] text-slate-300 mt-1">{receipt.formattedDate}</p>
          </div>
        </div>

        {/* Cuerpo */}
        <div className="p-7 space-y-6">
          {/* Importe */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Abonado
              </p>
              <p className="text-3xl font-black text-[#0A2A5B] mt-0.5">{formattedTotal}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Medio de Pago
              </p>
              <p className="text-sm font-bold text-slate-800 mt-0.5">{receipt.paymentMethod}</p>
            </div>
          </div>

          {/* Ruta */}
          <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#0A2A5B] shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Origen</p>
                <p className="text-sm font-semibold text-slate-800">{receipt.origin}</p>
              </div>
            </div>
            <div className="border-t border-slate-100 pt-3 flex items-start gap-3">
              <Navigation className="w-4 h-4 text-[#FF5A19] shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Destino</p>
                <p className="text-sm font-semibold text-slate-800">{receipt.destination}</p>
              </div>
            </div>
          </div>

          {/* Detalles */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Pasajero</span>
              <span className="font-bold text-slate-800">{receipt.passengerName}</span>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Conductor</span>
              <span className="font-bold text-slate-800 flex items-center gap-1">
                <Car className="w-3.5 h-3.5 text-[#0A2A5B]" /> {receipt.driverName}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Patente</span>
              <span className="font-mono font-bold text-[#0A2A5B]">
                {receipt.vehiclePlate || 'Habilitada'}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Distancia / Tiempo</span>
              <span className="font-bold text-slate-800">
                {receipt.distanceKm.toFixed(1)} km · {Math.round(receipt.durationMinutes)} min
              </span>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-200 pt-4 text-center text-[11px] text-slate-400">
            Documento informativo emitido automáticamente por TravelApp Ecosystem · Consultas: hola@travelapp.ar
          </div>
        </div>
      </div>
    </div>
  );
}
