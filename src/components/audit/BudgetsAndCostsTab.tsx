'use client';

import React, { useState, useMemo } from 'react';
import {
  Layers,
  Plus,
  Pencil,
  Archive,
  CheckCircle2,
  Receipt,
  CalendarClock,
  X,
  Trash2,
} from 'lucide-react';
import { collection, addDoc, updateDoc, deleteDoc, doc, increment } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  CollectorAccount,
  CostCenterSummary,
  EcosystemCostItem,
  EcosystemTreasurySummary,
  MajorAccount,
  formatEcosystemMoney,
  monthlyEquivalentAmount,
} from '@/lib/ecosystem-finance';

const fmtMoney = formatEcosystemMoney;

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10';
const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';

const COST_CATEGORIES = [
  'Marketing / Ads',
  'Promociones / Descuentos',
  'IT / Software / Servidores',
  'Sueldos / Honorarios',
  'Alquiler / Inmueble',
  'Seguros / Flota',
  'Operativo / Prestadores',
  'Impuestos / Bancarios',
  'Otros',
];

interface BudgetsAndCostsTabProps {
  majorAccounts: MajorAccount[];
  costItems: EcosystemCostItem[];
  bankAccounts: CollectorAccount[];
  treasury: EcosystemTreasurySummary;
  branches: { id: string; name: string }[];
}

export function BudgetsAndCostsTab({
  majorAccounts,
  costItems,
  bankAccounts,
  treasury,
  branches,
}: BudgetsAndCostsTabProps) {
  const { user } = useAuth();
  const actorEmail = user?.email || 'sistema@travelapp.ar';

  const [ccUnitFilter, setCcUnitFilter] = useState<string>('all');
  const [costTypeFilter, setCostTypeFilter] = useState<'all' | 'fijo' | 'variable'>('all');
  const [costUnitFilter, setCostUnitFilter] = useState<string>('all');

  const [ccEditModal, setCcEditModal] = useState<
    | { mode: 'create' | 'edit'; cc?: CostCenterSummary }
    | { mode: 'adjust'; action: 'fund' | 'return'; cc: CostCenterSummary }
    | null
  >(null);
  const [costModal, setCostModal] = useState<EcosystemCostItem | 'new' | null>(null);
  const [payCostModal, setPayCostModal] = useState<EcosystemCostItem | null>(null);

  const activeMajors = useMemo(
    () => treasury.majorAccountSummaries,
    [treasury.majorAccountSummaries]
  );

  const filteredCenters = useMemo(() => {
    if (ccUnitFilter === 'all') return treasury.allCostCenterSummaries;
    return treasury.allCostCenterSummaries.filter((c) => c.majorAccountId === ccUnitFilter);
  }, [treasury.allCostCenterSummaries, ccUnitFilter]);

  const filteredCostItems = useMemo(() => {
    return costItems.filter((item) => {
      if (item.status === 'completed') return false;
      if (costTypeFilter !== 'all' && item.costType !== costTypeFilter) return false;
      if (costUnitFilter !== 'all' && item.majorAccountId !== costUnitFilter) return false;
      return true;
    });
  }, [costItems, costTypeFilter, costUnitFilter]);

  const handleArchiveCostCenter = async (cc: CostCenterSummary) => {
    const confirmText =
      cc.availableBalance > 0
        ? `¿Archivar "${cc.majorAccountName} / ${cc.name}"? Los ${fmtMoney(cc.availableBalance)} disponibles volverán al Saldo Principal Libre de ${cc.majorAccountName}.`
        : `¿Archivar "${cc.majorAccountName} / ${cc.name}"?`;
    if (!window.confirm(confirmText)) return;

    const now = Date.now();
    const refundable = Math.max(0, cc.availableBalance);
    if (refundable > 0) {
      await addDoc(collection(db, 'transactions'), {
        date: now,
        concept: `Cierre y devolución de sub-caja: ${cc.majorAccountName} / ${cc.name}`,
        kind: 'budget_return',
        type: 'ingreso',
        costCategory: 'operativo',
        amount: refundable,
        currency: 'ARS',
        majorAccountId: cc.majorAccountId,
        majorAccountName: cc.majorAccountName,
        businessUnit: cc.majorAccountName,
        costCenterId: cc.id,
        costCenterName: cc.name,
        status: 'completado',
        userEmail: actorEmail,
        branchName: branches[0]?.name || 'General',
      });
    }

    await updateDoc(doc(db, 'cost_centers', cc.id), {
      allocatedAmount: Math.max(0, cc.spentAmount),
      status: 'archived',
      updatedAt: now,
    });
  };

  return (
    <div className="space-y-8">
      {/* BLOQUE 1: CENTROS DE COSTO Y PRESUPUESTOS (SUB-CAJAS) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#ff6b00]" />
            <div>
              <h2 className="text-lg font-bold text-[#0a2a5b]">
                Centros de Costo &amp; Presupuestos por Unidad
              </h2>
              <p className="text-xs text-slate-500">
                Modelo Sub-caja directa: cada presupuesto asignado se separa del Saldo Principal de su Cuenta Mayor.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={ccUnitFilter}
              onChange={(e) => setCcUnitFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-[#0a2a5b] outline-none"
            >
              <option value="all">Todas las Cuentas Mayores</option>
              {activeMajors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={activeMajors.length === 0}
              onClick={() => setCcEditModal({ mode: 'create' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff6b00] hover:bg-[#e55f00] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nuevo Centro de Costo
            </button>
          </div>
        </div>

        {activeMajors.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-500">
            Creá primero al menos una <strong>Cuenta Mayor</strong> en la pestaña{' '}
            <strong>Tesorería &amp; Unidades</strong> para asignarle Centros de Costo.
          </div>
        ) : filteredCenters.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-500">
            No hay Centros de Costo activos para el filtro seleccionado.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCenters.map((cc) => {
              const over = cc.availableBalance < 0;
              return (
                <div
                  key={cc.id}
                  className="rounded-xl border border-slate-200/90 bg-white/90 p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: cc.majorAccountColor || '#0a2a5b' }}
                        >
                          {cc.majorAccountName}
                        </span>
                        <h3 className="text-sm font-bold text-[#0a2a5b] mt-1.5">
                          {cc.majorAccountName} / {cc.name}
                        </h3>
                        {cc.periodLabel && (
                          <p className="text-[11px] text-slate-400">{cc.periodLabel}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCcEditModal({ mode: 'edit', cc })}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#0a2a5b] hover:bg-slate-100 cursor-pointer"
                          title="Editar nombre / período"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveCostCenter(cc)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Archivar Centro de Costo"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400">Separado</p>
                        <p className="text-xs font-bold text-[#0a2a5b]">
                          {fmtMoney(cc.allocatedAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400">Consumido</p>
                        <p className="text-xs font-bold text-slate-700">
                          {fmtMoney(cc.spentAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400">Disponible</p>
                        <p
                          className={`text-xs font-bold ${
                            over ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {fmtMoney(cc.availableBalance)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            over
                              ? 'bg-red-500'
                              : cc.utilizationPct >= 80
                                ? 'bg-amber-500'
                                : 'bg-[#0a2a5b]'
                          }`}
                          style={{ width: `${Math.min(100, cc.utilizationPct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 text-right">
                        {cc.utilizationPct}% ejecutado
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCcEditModal({ mode: 'adjust', action: 'fund', cc })}
                      className="font-bold text-[#0a2a5b] hover:underline cursor-pointer"
                    >
                      + Ampliar presupuesto
                    </button>
                    <button
                      type="button"
                      disabled={cc.availableBalance <= 0}
                      onClick={() => setCcEditModal({ mode: 'adjust', action: 'return', cc })}
                      className="font-bold text-slate-500 hover:text-slate-800 disabled:opacity-40 hover:underline cursor-pointer"
                    >
                      ↩ Devolver saldo
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* BLOQUE 2: COSTOS FIJOS Y VARIABLES */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#0a2a5b]" />
            <div>
              <h2 className="text-lg font-bold text-[#0a2a5b]">
                Matriz de Costos Fijos &amp; Variables
              </h2>
              <p className="text-xs text-slate-500">
                Definí tus costos recurrentes o variables por Cuenta Mayor / Centro de Costo e imputalos con un clic.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={costTypeFilter}
              onChange={(e) => setCostTypeFilter(e.target.value as any)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-[#0a2a5b] outline-none"
            >
              <option value="all">Fijos y Variables</option>
              <option value="fijo">Solo Costos Fijos</option>
              <option value="variable">Solo Costos Variables</option>
            </select>
            <select
              value={costUnitFilter}
              onChange={(e) => setCostUnitFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-[#0a2a5b] outline-none"
            >
              <option value="all">Todas las Unidades</option>
              {activeMajors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={activeMajors.length === 0}
              onClick={() => setCostModal('new')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Nuevo Costo Fijo / Variable
            </button>
          </div>
        </div>

        {/* Resumen Costos */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200/90 bg-white/85 p-4">
            <p className="text-xs font-semibold text-slate-500">Compromiso Fijo Mensualizado</p>
            <p className="text-xl font-bold text-[#0a2a5b] mt-1">
              {fmtMoney(treasury.monthlyFixedCommitment)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white/85 p-4">
            <p className="text-xs font-semibold text-slate-500">Costos Fijos Imputados (Mes)</p>
            <p className="text-xl font-bold text-slate-800 mt-1">
              {fmtMoney(treasury.currentMonthFixedSpent)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white/85 p-4">
            <p className="text-xs font-semibold text-slate-500">Costos Variables Ejecutados (Mes)</p>
            <p className="text-xl font-bold text-[#ff6b00] mt-1">
              {fmtMoney(treasury.currentMonthVariableSpent)}
            </p>
          </div>
        </div>

        {filteredCostItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-8 text-center text-xs text-slate-500">
            No hay costos registrados para el filtro actual. Hacé clic en{' '}
            <strong>+ Nuevo Costo Fijo / Variable</strong> para cargar tus gastos fijos (alquiler, servidores, seguros, sueldos) y variables (pautas, promos, viáticos).
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white/90">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#0a2a5b] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-bold">Concepto</th>
                  <th className="py-3 px-4 font-bold">Tipo</th>
                  <th className="py-3 px-4 font-bold">Cuenta Mayor / CC</th>
                  <th className="py-3 px-4 font-bold">Frecuencia</th>
                  <th className="py-3 px-4 font-bold text-right">Monto Base</th>
                  <th className="py-3 px-4 font-bold">Última Imputación</th>
                  <th className="py-3 px-4 font-bold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCostItems.map((item) => {
                  const parent = majorAccounts.find((m) => m.id === item.majorAccountId);
                  const cc = treasury.allCostCenterSummaries.find(
                    (c) => c.id === item.costCenterId
                  );
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800">{item.concept}</p>
                        <p className="text-[10px] text-slate-400">
                          {item.category}
                          {item.isTemporary && item.remainingInstallments !== undefined
                            ? ` · ${item.remainingInstallments} cuotas rest.`
                            : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.costType === 'fijo'
                              ? 'bg-[#0a2a5b]/10 text-[#0a2a5b]'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {item.costType === 'fijo' ? 'Fijo' : 'Variable'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#0a2a5b]">
                          {parent?.name || 'Unidad'}
                        </span>
                        {cc ? (
                          <span className="text-slate-500"> / {cc.name}</span>
                        ) : (
                          <span className="text-[10px] text-slate-400 block">
                            Directo de la Unidad
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600">
                        {item.frequency}
                        {item.dueDay ? ` (día ${item.dueDay})` : ''}
                        {item.costType === 'fijo' && item.frequency !== 'mensual' && item.frequency !== 'unico' && (
                          <span className="block text-[10px] text-slate-400">
                            ~{fmtMoney(monthlyEquivalentAmount(item))}/mes
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#0a2a5b]">
                        {fmtMoney(item.amount, parent?.currency || 'ARS')}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {item.lastPaidAt ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {new Date(item.lastPaidAt).toLocaleDateString('es-AR')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <CalendarClock className="w-3.5 h-3.5" /> Sin imputar
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPayCostModal(item)}
                            className="px-2.5 py-1 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Imputar / Pagar
                          </button>
                          <button
                            type="button"
                            onClick={() => setCostModal(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#0a2a5b] hover:bg-slate-100 cursor-pointer"
                            title="Editar costo"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar "${item.concept}" de la matriz de costos?`)) {
                                deleteDoc(doc(db, 'ecosystem_costs', item.id));
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Eliminar costo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modales internos */}
      {ccEditModal && (
        <CostCenterManageModal
          modal={ccEditModal}
          majorAccounts={activeMajors}
          actorEmail={actorEmail}
          branches={branches}
          onClose={() => setCcEditModal(null)}
        />
      )}

      {costModal && (
        <EcosystemCostModal
          initial={costModal === 'new' ? undefined : costModal}
          majorAccounts={activeMajors}
          bankAccounts={bankAccounts}
          onClose={() => setCostModal(null)}
        />
      )}

      {payCostModal && (
        <PayCostModal
          item={payCostModal}
          majorAccounts={activeMajors}
          bankAccounts={bankAccounts}
          branches={branches}
          actorEmail={actorEmail}
          onClose={() => setPayCostModal(null)}
        />
      )}
    </div>
  );
}

// ── Modal gestión Centro de Costo ──────────────────────────────────────────────
function CostCenterManageModal({
  modal,
  majorAccounts,
  actorEmail,
  branches,
  onClose,
}: {
  modal:
    | { mode: 'create' | 'edit'; cc?: CostCenterSummary }
    | { mode: 'adjust'; action: 'fund' | 'return'; cc: CostCenterSummary };
  majorAccounts: EcosystemTreasurySummary['majorAccountSummaries'];
  actorEmail: string;
  branches: { id: string; name: string }[];
  onClose: () => void;
}) {
  const isAdjust = modal.mode === 'adjust';
  const editingCc = modal.mode === 'edit' ? modal.cc : undefined;

  const [majorAccountId, setMajorAccountId] = useState(
    editingCc?.majorAccountId || majorAccounts[0]?.id || ''
  );
  const [name, setName] = useState(editingCc?.name || '');
  const [periodLabel, setPeriodLabel] = useState(editingCc?.periodLabel || '');
  const [amount, setAmount] = useState(modal.mode === 'create' ? '' : '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const now = Date.now();
    try {
      if (modal.mode === 'create') {
        const numeric = Math.max(0, Number(amount || 0));
        const unit = majorAccounts.find((m) => m.id === majorAccountId);
        if (!unit || !name.trim()) return;
        const ccRef = await addDoc(collection(db, 'cost_centers'), {
          majorAccountId: unit.id,
          name: name.trim(),
          periodLabel: periodLabel.trim(),
          allocatedAmount: numeric,
          status: 'active',
          createdAt: now,
          updatedAt: now,
          createdBy: actorEmail,
        });
        if (numeric > 0) {
          await addDoc(collection(db, 'transactions'), {
            date: now,
            concept: `Asignación a Centro de Costo: ${unit.name} / ${name.trim()}`,
            kind: 'budget_allocation',
            type: 'egreso',
            costCategory: 'operativo',
            amount: numeric,
            currency: unit.currency,
            majorAccountId: unit.id,
            majorAccountName: unit.name,
            businessUnit: unit.name,
            costCenterId: ccRef.id,
            costCenterName: name.trim(),
            status: 'completado',
            userEmail: actorEmail,
            branchName: branches[0]?.name || 'General',
          });
        }
      } else if (modal.mode === 'edit' && editingCc) {
        await updateDoc(doc(db, 'cost_centers', editingCc.id), {
          name: name.trim(),
          periodLabel: periodLabel.trim(),
          updatedAt: now,
        });
      } else if (isAdjust) {
        const numeric = Math.max(0, Number(amount || 0));
        if (numeric <= 0) return;
        const { action, cc } = modal;
        if (action === 'fund') {
          await updateDoc(doc(db, 'cost_centers', cc.id), {
            allocatedAmount: Number(cc.allocatedAmount || 0) + numeric,
            updatedAt: now,
          });
          await addDoc(collection(db, 'transactions'), {
            date: now,
            concept: `Ampliación presupuesto: ${cc.majorAccountName} / ${cc.name}`,
            kind: 'budget_allocation',
            type: 'egreso',
            costCategory: 'operativo',
            amount: numeric,
            currency: 'ARS',
            majorAccountId: cc.majorAccountId,
            majorAccountName: cc.majorAccountName,
            businessUnit: cc.majorAccountName,
            costCenterId: cc.id,
            costCenterName: cc.name,
            status: 'completado',
            userEmail: actorEmail,
            branchName: branches[0]?.name || 'General',
          });
        } else {
          const finalReturn = Math.min(numeric, Math.max(0, cc.availableBalance));
          if (finalReturn <= 0) return;
          await updateDoc(doc(db, 'cost_centers', cc.id), {
            allocatedAmount: Math.max(cc.spentAmount, Number(cc.allocatedAmount || 0) - finalReturn),
            updatedAt: now,
          });
          await addDoc(collection(db, 'transactions'), {
            date: now,
            concept: `Devolución a Unidad: ${cc.majorAccountName} / ${cc.name}`,
            kind: 'budget_return',
            type: 'ingreso',
            costCategory: 'operativo',
            amount: finalReturn,
            currency: 'ARS',
            majorAccountId: cc.majorAccountId,
            majorAccountName: cc.majorAccountName,
            businessUnit: cc.majorAccountName,
            costCenterId: cc.id,
            costCenterName: cc.name,
            status: 'completado',
            userEmail: actorEmail,
            branchName: branches[0]?.name || 'General',
          });
        }
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-bold text-[#0a2a5b]">
            {modal.mode === 'create'
              ? 'Nuevo Centro de Costo'
              : modal.mode === 'edit'
                ? `Editar ${modal.cc?.name ?? 'Centro de Costo'}`
                : modal.mode === 'adjust' && modal.action === 'fund'
                  ? `Ampliar Presupuesto · ${modal.cc.name}`
                  : modal.mode === 'adjust'
                    ? `Devolver Saldo · ${modal.cc.name}`
                    : 'Centro de Costo'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {modal.mode === 'create' && (
            <div>
              <label className={labelCls}>Cuenta Mayor</label>
              <select
                required
                className={inputCls}
                value={majorAccountId}
                onChange={(e) => setMajorAccountId(e.target.value)}
              >
                {majorAccounts.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (Libre: {fmtMoney(m.mainAvailableBalance, m.currency)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {modal.mode !== 'adjust' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Nombre del Centro de Costo</label>
                <input
                  required
                  className={inputCls}
                  placeholder="Ej: Marketing, Promociones..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Período / Etiqueta</label>
                <input
                  className={inputCls}
                  placeholder="Ej: Dic 2026"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                />
              </div>
            </div>
          )}

          {(modal.mode === 'create' || modal.mode === 'adjust') && (
            <div>
              <label className={labelCls}>
                {modal.mode === 'create'
                  ? 'Presupuesto Inicial a Separar'
                  : modal.mode === 'adjust' && modal.action === 'fund'
                    ? 'Monto adicional a separar de la Unidad'
                    : `Monto a devolver (máx. ${fmtMoney(Math.max(0, modal.cc?.availableBalance ?? 0))})`}
              </label>
              <input
                required
                type="number"
                step="0.01"
                min={modal.mode === 'create' ? '0' : '0.01'}
                max={
                  modal.mode === 'adjust' && modal.action === 'return'
                    ? Math.max(0.01, modal.cc.availableBalance)
                    : undefined
                }
                className={inputCls}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Crear / Editar Costo Fijo o Variable ────────────────────────────────
function EcosystemCostModal({
  initial,
  majorAccounts,
  bankAccounts,
  onClose,
}: {
  initial?: EcosystemCostItem;
  majorAccounts: EcosystemTreasurySummary['majorAccountSummaries'];
  bankAccounts: CollectorAccount[];
  onClose: () => void;
}) {
  const [concept, setConcept] = useState(initial?.concept || '');
  const [costType, setCostType] = useState<'fijo' | 'variable'>(initial?.costType || 'fijo');
  const [category, setCategory] = useState(initial?.category || COST_CATEGORIES[0]);
  const [majorAccountId, setMajorAccountId] = useState(
    initial?.majorAccountId || majorAccounts[0]?.id || ''
  );
  const [costCenterId, setCostCenterId] = useState(initial?.costCenterId || '');
  const [fundingAccountId, setFundingAccountId] = useState(
    initial?.fundingAccountId || 'mp_primary'
  );
  const [amount, setAmount] = useState(String(initial?.amount ?? ''));
  const [frequency, setFrequency] = useState<EcosystemCostItem['frequency']>(
    initial?.frequency || (initial?.costType === 'variable' ? 'unico' : 'mensual')
  );
  const [dueDay, setDueDay] = useState(initial?.dueDay ? String(initial.dueDay) : '');
  const [isTemporary, setIsTemporary] = useState(Boolean(initial?.isTemporary));
  const [remainingInstallments, setRemainingInstallments] = useState(
    initial?.remainingInstallments ? String(initial.remainingInstallments) : ''
  );
  const [saving, setSaving] = useState(false);

  const selectedMajor = majorAccounts.find((m) => m.id === majorAccountId);
  const availableCcs = selectedMajor?.costCenters || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!concept.trim() || !majorAccountId) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        concept: concept.trim(),
        costType,
        category,
        majorAccountId,
        costCenterId: costCenterId || null,
        fundingAccountId,
        amount: Number(amount || 0),
        frequency,
        dueDay: dueDay ? Number(dueDay) : null,
        isTemporary,
        remainingInstallments: isTemporary ? Number(remainingInstallments || 1) : null,
        status: 'active',
      };
      if (initial) {
        await updateDoc(doc(db, 'ecosystem_costs', initial.id), payload);
      } else {
        await addDoc(collection(db, 'ecosystem_costs'), {
          ...payload,
          createdAt: Date.now(),
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-[#0a2a5b]">
            {initial ? 'Editar Costo' : 'Nuevo Costo Fijo o Variable'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setCostType('fijo');
                if (frequency === 'unico') setFrequency('mensual');
              }}
              className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                costType === 'fijo'
                  ? 'bg-[#0a2a5b] border-[#0a2a5b] text-white'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Costo Fijo
            </button>
            <button
              type="button"
              onClick={() => setCostType('variable')}
              className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                costType === 'variable'
                  ? 'bg-[#ff6b00] border-[#ff6b00] text-white'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Costo Variable
            </button>
          </div>

          <div>
            <label className={labelCls}>Concepto</label>
            <input
              required
              className={inputCls}
              placeholder="Ej: Alquiler Oficina / Pauta Meta Ads"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Cuenta Mayor</label>
              <select
                required
                className={inputCls}
                value={majorAccountId}
                onChange={(e) => {
                  setMajorAccountId(e.target.value);
                  setCostCenterId('');
                }}
              >
                {majorAccounts.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Centro de Costo (Sub-caja opcional)</label>
              <select
                className={inputCls}
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
              >
                <option value="">Directo de la Unidad</option>
                {availableCcs.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.name} (Disp: {fmtMoney(cc.availableBalance)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Monto</label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                className={inputCls}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Frecuencia</label>
              <select
                className={inputCls}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as any)}
              >
                <option value="mensual">Mensual</option>
                <option value="quincenal">Quincenal</option>
                <option value="semanal">Semanal</option>
                <option value="anual">Anual</option>
                <option value="unico">Único / Eventual</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Día Vto. (opcional)</label>
              <input
                type="number"
                min="1"
                max="31"
                placeholder="1-31"
                className={inputCls}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Categoría</label>
              <select
                className={inputCls}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {COST_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Cuenta de Pago Sugerida</label>
              <select
                className={inputCls}
                value={fundingAccountId}
                onChange={(e) => setFundingAccountId(e.target.value)}
              >
                <option value="mp_primary">Mercado Pago Principal</option>
                {bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div>
              <p className="text-xs font-bold text-[#0a2a5b]">¿Es temporal / en cuotas?</p>
              <p className="text-[10px] text-slate-400">
                Descuenta cuotas restantes en cada imputación
              </p>
            </div>
            <input
              type="checkbox"
              checked={isTemporary}
              onChange={(e) => setIsTemporary(e.target.checked)}
              className="w-4 h-4 accent-[#0a2a5b] cursor-pointer"
            />
          </div>

          {isTemporary && (
            <div>
              <label className={labelCls}>Cuotas Restantes</label>
              <input
                type="number"
                min="1"
                className={inputCls}
                value={remainingInstallments}
                onChange={(e) => setRemainingInstallments(e.target.value)}
              />
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar Costo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Imputar / Pagar un Costo Registrado ─────────────────────────────────
function PayCostModal({
  item,
  majorAccounts,
  bankAccounts,
  branches,
  actorEmail,
  onClose,
}: {
  item: EcosystemCostItem;
  majorAccounts: EcosystemTreasurySummary['majorAccountSummaries'];
  bankAccounts: CollectorAccount[];
  branches: { id: string; name: string }[];
  actorEmail: string;
  onClose: () => void;
}) {
  const parent = majorAccounts.find((m) => m.id === item.majorAccountId);
  const cc = parent?.costCenters.find((c) => c.id === item.costCenterId);

  const [amount, setAmount] = useState(String(item.amount || 0));
  const [fundingAccountId, setFundingAccountId] = useState(
    item.fundingAccountId || parent?.linkedCollectorAccountId || 'mp_primary'
  );
  const [saving, setSaving] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount || 0);
    if (numeric <= 0) return;

    setSaving(true);
    try {
      const now = Date.now();
      await addDoc(collection(db, 'transactions'), {
        date: now,
        concept: `${item.concept}${cc ? ` (${cc.name})` : ''}`,
        kind: 'standard',
        type: 'egreso',
        costCategory: item.costType,
        category: item.category,
        amount: numeric,
        currency: parent?.currency || 'ARS',
        majorAccountId: item.majorAccountId,
        majorAccountName: parent?.name || 'Unidad',
        businessUnit: parent?.name || 'Unidad',
        costCenterId: cc?.id || null,
        costCenterName: cc?.name || null,
        fundingAccountId,
        costItemId: item.id,
        status: 'completado',
        userEmail: actorEmail,
        branchName: branches[0]?.name || 'General',
      });

      const costUpdates: Record<string, any> = { lastPaidAt: now };
      if (item.isTemporary && typeof item.remainingInstallments === 'number') {
        const nextRem = Math.max(0, item.remainingInstallments - 1);
        costUpdates.remainingInstallments = nextRem;
        if (nextRem === 0) costUpdates.status = 'completed';
      }
      await updateDoc(doc(db, 'ecosystem_costs', item.id), costUpdates);
      const matchedBank = bankAccounts.find((b) => b.id === fundingAccountId);
      if (matchedBank) {
        await updateDoc(doc(db, 'bank_accounts', matchedBank.id), {
          balance: increment(-numeric),
          updatedAt: now,
        }).catch(() => {});
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-bold text-[#0a2a5b]">
            Imputar Pago · {item.concept}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
            <p>
              Impacta en: <strong className="text-[#0a2a5b]">{parent?.name || 'Unidad'}</strong>
              {cc ? (
                <>
                  {' '}
                  / <strong className="text-[#ff6b00]">{cc.name}</strong> (Disp.{' '}
                  {fmtMoney(cc.availableBalance)})
                </>
              ) : (
                ' (Saldo Principal Libre)'
              )}
            </p>
            <p className="text-[11px] text-slate-400">
              Clasificación: Costo {item.costType === 'fijo' ? 'Fijo' : 'Variable'} · {item.category}
            </p>
          </div>

          <div>
            <label className={labelCls}>Monto a imputar</label>
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              className={inputCls}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div>
            <label className={labelCls}>Cuenta desde la que se abona</label>
            <select
              className={inputCls}
              value={fundingAccountId}
              onChange={(e) => setFundingAccountId(e.target.value)}
            >
              <option value="mp_primary">Mercado Pago Principal</option>
              {bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Imputando...' : 'Confirmar Pago'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
