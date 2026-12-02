'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';

export default function MPConnectDisabledPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl text-slate-800 flex flex-col items-center gap-5">
        <div className="h-14 w-14 rounded-full bg-sky-50 flex items-center justify-center text-[#009EE3]">
          <ShieldCheck className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-black text-slate-900">Flujo Migrado a Checkout Pro Oficial</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          La vinculación manual sandbox fue retirada por seguridad. Los pasajeros pagan directamente
          con Mercado Pago Checkout Pro desde la app móvil y los conductores vinculan su cuenta
          desde Billetera mediante OAuth 2.0 oficial.
        </p>
        <Link
          href="/"
          className="w-full py-3 rounded-2xl bg-[#0A2A5B] text-white font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#071f45] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a TravelApp</span>
        </Link>
      </div>
    </div>
  );
}
