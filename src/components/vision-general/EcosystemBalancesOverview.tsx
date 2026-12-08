'use client';

import React from 'react';
import Link from 'next/link';
import { Landmark, Wallet, PiggyBank, ArrowUpRight, RefreshCw } from 'lucide-react';
import { useEcosystemFinance } from '@/hooks/useEcosystemFinance';

const fmtMoney = (n: number, currency = 'ARS') => {
  const prefix = currency === 'USD' ? 'U$D ' : '$';
  const sign = n < 0 ? '-' : '';
  return `${sign}${prefix}${Math.abs(Math.round(n)).toLocaleString('es-AR')}`;
};

export function EcosystemBalancesOverview() {
  const { loading, mpData, treasury, refreshMp } = useEcosystemFinance();

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/85 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#0a2a5b] flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5" /> Tesorería &amp; Saldos en Vivo por Unidad de Negocio
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Control unificado de cuentas recaudadoras, Cuentas Mayores y sub-cajas de Centros de Costo.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={refreshMp}
            disabled={mpData.loading}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#0a2a5b] cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${mpData.loading ? 'animate-spin' : ''}`} />
            Sincronizar MP
          </button>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0a2a5b] hover:underline"
          >
            Abrir Administración <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 3 métricas rápidas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#0a2a5b]/15 bg-[#0a2a5b]/[0.03] p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Liquidez Recaudada</p>
            <p className="text-lg font-bold text-[#0a2a5b] mt-0.5">
              {fmtMoney(treasury.physicalLiquidityTotal)}
            </p>
            <p className="text-[10px] text-slate-500">
              MP: {fmtMoney(treasury.mpPhysicalLiquidity)} · Bancos:{' '}
              {fmtMoney(treasury.manualAccountsLiquidity)}
            </p>
          </div>
          <Landmark className="w-5 h-5 text-[#0a2a5b]/70 shrink-0" />
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Saldo Libre en Unidades</p>
            <p className="text-lg font-bold text-[#0a2a5b] mt-0.5">
              {fmtMoney(treasury.unitsMainBalanceTotal)}
            </p>
            <p className="text-[10px] text-slate-500">
              {treasury.majorAccountSummaries.length} Cuenta(s) Mayor(es)
            </p>
          </div>
          <Wallet className="w-5 h-5 text-[#0a2a5b]/70 shrink-0" />
        </div>

        <div className="rounded-xl border border-orange-200/70 bg-orange-50/40 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">En Centros de Costo</p>
            <p className="text-lg font-bold text-[#ff6b00] mt-0.5">
              {fmtMoney(treasury.unitsSubVaultsBalanceTotal)}
            </p>
            <p className="text-[10px] text-slate-500">
              {treasury.allCostCenterSummaries.length} sub-caja(s) activa(s)
            </p>
          </div>
          <PiggyBank className="w-5 h-5 text-[#ff6b00]/80 shrink-0" />
        </div>
      </div>

      {/* Tarjetas por Cuenta Mayor */}
      {loading ? (
        <p className="text-xs text-slate-400 py-2">Cargando saldos en tiempo real...</p>
      ) : treasury.majorAccountSummaries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Aún no definiste Cuentas Mayores en <strong>Administración</strong>. Crealas desde cero para ver acá el saldo separado de cada unidad de negocio en tiempo real.
          </p>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0a2a5b] text-white text-xs font-bold shrink-0 w-fit"
          >
            Configurar Cuentas Mayores →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {treasury.majorAccountSummaries.map((unit) => (
            <div
              key={unit.id}
              className="rounded-xl border border-slate-200/90 bg-white p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold text-[#0a2a5b] truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: unit.color || '#0a2a5b' }}
                  />
                  {unit.name}
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {unit.costCenters.length} CC
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-[10px] text-slate-400">Saldo Principal</p>
                  <p
                    className={`text-base font-bold ${
                      unit.mainAvailableBalance < 0 ? 'text-red-600' : 'text-[#0a2a5b]'
                    }`}
                  >
                    {fmtMoney(unit.mainAvailableBalance, unit.currency)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400">En Sub-cajas CC</p>
                  <p className="text-sm font-bold text-[#ff6b00]">
                    {fmtMoney(unit.subVaultsAvailableBalance, unit.currency)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
