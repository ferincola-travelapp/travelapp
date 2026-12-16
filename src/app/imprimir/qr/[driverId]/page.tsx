'use client';

import React, { useEffect, useState, use } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Printer, X, Loader2, QrCode } from 'lucide-react';

interface PrintableDriverInfo {
  id: string;
  name: string;
  vehicleBrand: string;
  vehiclePlate: string;
  vehicleColor: string;
}

export default function PrintableDriverQrPage({
  params,
}: {
  params: Promise<{ driverId: string }>;
}) {
  const { driverId } = use(params);
  const [driver, setDriver] = useState<PrintableDriverInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let data: any = null;
        const pubSnap = await getDoc(doc(db, 'drivers_public', driverId)).catch(() => null);
        if (pubSnap?.exists()) {
          data = pubSnap.data();
        } else {
          const drvSnap = await getDoc(doc(db, 'drivers', driverId)).catch(() => null);
          if (drvSnap?.exists()) data = drvSnap.data();
        }
        if (!active) return;

        if (data) {
          const fullName =
            data.name ||
            data.displayName ||
            `${data.firstName || ''} ${data.lastName || ''}`.trim() ||
            'Conductor Oficial';
          const plate =
            data.vehiclePlate ||
            data.vehicle?.licensePlate ||
            data.activeVehicle?.plate ||
            driverId.slice(0, 8).toUpperCase();
          const brand =
            data.vehicleBrand ||
            `${data.vehicle?.make || ''} ${data.vehicle?.model || ''}`.trim() ||
            data.activeVehicle?.brand ||
            'Vehículo Habilitado';
          const color =
            data.vehicleColor ||
            data.vehicle?.color ||
            data.activeVehicle?.color ||
            '';
          setDriver({
            id: driverId,
            name: fullName,
            vehicleBrand: brand,
            vehiclePlate: String(plate).toUpperCase(),
            vehicleColor: color,
          });
        } else {
          setDriver({
            id: driverId,
            name: 'Conductor TravelCab',
            vehicleBrand: 'Vehículo Habilitado',
            vehiclePlate: driverId.slice(0, 8).toUpperCase(),
            vehicleColor: '',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [driverId]);

  const payUrl = `https://www.travelapp.ar/pagar/${encodeURIComponent(driverId)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&ecc=H&margin=6&data=${encodeURIComponent(
    payUrl
  )}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-slate-500 text-sm font-semibold gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#0a2a5b]" />
        <span>Preparando cartel oficial de ventanilla...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-6 px-4 print:p-0 flex flex-col items-center">
      {/* Barra superior (no se imprime) */}
      <div className="w-full max-w-md mb-4 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-xs print:hidden">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0a2a5b]">
          <QrCode className="w-4 h-4 text-[#ff5a19]" />
          <span>Vista limpia lista para imprimir</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a2a5b] hover:bg-[#071f45] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.close()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>

      {/* Cartel Oficial TravelCab */}
      <div className="w-full max-w-[420px] bg-white border-2 border-slate-800 rounded-3xl p-6 shadow-xl print:shadow-none flex flex-col items-center text-center">
        {/* Franja de Marca */}
        <div className="w-full bg-[#0A2A5B] text-white py-3.5 px-5 rounded-2xl mb-4 flex items-center justify-between">
          <span className="text-xl font-extrabold tracking-wider">
            TRAVEL<span className="text-[#FF5A19]">CAB</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest bg-white/15 text-white border border-white/25 px-2.5 py-0.5 rounded-full">
            MÓVIL OFICIAL
          </span>
        </div>

        <h1 className="text-lg font-extrabold text-[#0A2A5B] uppercase tracking-wide">
          Escaneá con tu celular
        </h1>
        <p className="text-xs text-slate-500 font-medium mt-1 mb-4">
          Pagá tu viaje con Mercado Pago o iniciá traslado directo al instante
        </p>

        {/* Código QR con Logo TravelCab al Centro */}
        <div className="relative inline-flex items-center justify-center p-3.5 bg-white border-2 border-slate-200 rounded-2xl mb-4">
          <img
            src={qrSrc}
            alt={`QR TravelCab ${driver?.vehiclePlate || ''}`}
            className="w-60 h-60 object-contain"
          />
          <div className="absolute w-16 h-16 rounded-2xl bg-white p-1.5 shadow-md border-2 border-white flex items-center justify-center">
            <img
              src="/assets/favicom.png"
              alt="TravelCab"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
        </div>

        {/* Patente destacada */}
        <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-2.5 px-4 mb-3">
          <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">
            Patente / Dominio Habilitado
          </p>
          <p className="text-2xl font-black text-[#0A2A5B] tracking-widest font-mono mt-0.5">
            {driver?.vehiclePlate || 'TAXI'}
          </p>
        </div>

        {/* Conductor & Vehículo */}
        <div className="w-full grid grid-cols-2 gap-2 text-left text-xs mb-3">
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Conductor
            </span>
            <span className="font-bold text-slate-800 block truncate">
              {driver?.name}
            </span>
          </div>
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Vehículo
            </span>
            <span className="font-bold text-slate-800 block truncate">
              {driver?.vehicleBrand}
              {driver?.vehicleColor ? ` (${driver.vehicleColor})` : ''}
            </span>
          </div>
        </div>

        {/* Instrucciones */}
        <div className="w-full bg-sky-50 border border-sky-100 rounded-2xl p-3 text-left">
          <p className="text-[10px] font-extrabold text-[#0A2A5B] uppercase tracking-wider mb-1">
            ¿Cómo funciona?
          </p>
          <ol className="text-[11px] text-slate-700 space-y-0.5 list-decimal list-inside font-medium leading-relaxed">
            <li>Abrí la cámara de tu celular y escaneá este QR.</li>
            <li>Aboná directo con <b>Mercado Pago</b> o abrí <b>TravelCab</b>.</li>
            <li>Tu viaje queda registrado y con recibo automático.</li>
          </ol>
        </div>

        <p className="mt-3 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
          TravelApp Ecosystem · www.travelapp.ar
        </p>
      </div>
    </div>
  );
}
