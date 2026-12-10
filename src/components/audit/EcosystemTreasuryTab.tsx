'use client';

import React, { useState, useMemo } from 'react';
import {
  Landmark,
  Wallet,
  Layers,
  TrendingUp,
  Plus,
  ArrowLeftRight,
  RefreshCw,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Undo2,
  X,
  Building2,
  PiggyBank,
} from 'lucide-react';
import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  AUTO_SOURCE_LABELS,
  AutoSourceKey,
  CollectorAccount,
  CostClassification,
  CostCenterSummary,
  EcosystemCurrency,
  EcosystemTreasurySummary,
  MAJOR_ACCOUNT_COLORS,
  MajorAccount,
  MajorAccountSummary,
  MpBalanceSummary,
  UnifiedFinancialMovement,
  formatEcosystemMoney,
} from '@/lib/ecosystem-finance';

const fmtMoney = formatEcosystemMoney;

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#0a2a5b] focus:ring-2 focus:ring-[#0a2a5b]/10';
const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';

interface EcosystemTreasuryTabProps {
  majorAccounts: MajorAccount[];
  bankAccounts: CollectorAccount[];
  mpData: MpBalanceSummary;
  treasury: EcosystemTreasurySummary;
  branches: { id: string; name: string }[];
  onRefreshMp: () => void;
  onGoToBudgetsAndCosts?: () => void;
}

export function EcosystemTreasuryTab({
  majorAccounts,
  bankAccounts,
  mpData,
  treasury,
  branches,
  onRefreshMp,
  onGoToBudgetsAndCosts,
}: EcosystemTreasuryTabProps) {
  const { user } = useAuth();
  const actorEmail = user?.email || 'sistema@travelapp.ar';

  // Modales
  const [majorModal, setMajorModal] = useState<MajorAccount | 'new' | null>(null);
  const [ccModal, setCcModal] = useState<{ defaultMajorId?: string } | null>(null);
  const [ccActionModal, setCcActionModal] = useState<{
    mode: 'fund' | 'return' | 'spend';
    cc: CostCenterSummary;
  } | null>(null);
  const [transferModal, setTransferModal] = useState(false);
  const [movementModal, setMovementModal] = useState<{
    defaultType?: 'ingreso' | 'egreso';
    defaultMajorId?: string;
    defaultCcId?: string;
  } | null>(null);

  // Asignación rápida de movimientos por conciliar
  const [assignSelections, setAssignSelections] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Formulario nueva cuenta manual / edición rápida de saldo
  const [accName, setAccName] = useState('');
  const [accBank, setAccBank] = useState('');
  const [accCbu, setAccCbu] = useState('');
  const [accBalance, setAccBalance] = useState('');
  const [accType, setAccType] = useState<'banco' | 'mercadopago' | 'billetera' | 'efectivo'>('banco');
  const [accMajorId, setAccMajorId] = useState('shared');
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [editingBankBalance, setEditingBankBalance] = useState('');
  const [editingMpBalance, setEditingMpBalance] = useState(false);
  const [mpBalanceInput, setMpBalanceInput] = useState('');
  const [savingMpRec, setSavingMpRec] = useState(false);

  const collectorOptions = useMemo(() => {
    const mpOptions = [
      { id: 'mp_primary', label: 'Mercado Pago Principal (Ecosistema)' },
      { id: 'mp_marketplace', label: 'Mercado Pago TravelCab / Split' },
      { id: 'mp_travelmarket', label: 'Mercado Pago TravelApp Turismo' },
      { id: 'mp_experience', label: 'Mercado Pago Experience' },
      { id: 'mp_lunaviajera', label: 'Mercado Pago Luna Viajera' },
    ];
    const manualOpts = bankAccounts.map((b) => ({
      id: b.id,
      label: `${b.name}${b.bank ? ` (${b.bank})` : ''}`,
    }));
    return [...mpOptions, ...manualOpts];
  }, [bankAccounts]);

  const getCollectorLabel = (id?: string) => {
    if (!id) return 'Mercado Pago Principal';
    return collectorOptions.find((o) => o.id === id)?.label || id;
  };

  const handleAssignMovement = async (mov: UnifiedFinancialMovement) => {
    const selectedMajorId = assignSelections[mov.id];
    if (!selectedMajorId) return;
    const targetMajor = majorAccounts.find((m) => m.id === selectedMajorId);
    if (!targetMajor) return;

    setSavingId(mov.id);
    try {
      await updateDoc(doc(db, mov.sourceCollection, mov.rawId), {
        majorAccountId: targetMajor.id,
        majorAccountName: targetMajor.name,
        businessUnit: targetMajor.name,
        conciliatedAt: Date.now(),
        conciliatedBy: actorEmail,
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleAddBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    await addDoc(collection(db, 'bank_accounts'), {
      name: accName.trim(),
      bank: accBank.trim(),
      cbu: accCbu.trim(),
      balance: Number(accBalance || 0),
      currency: 'ARS',
      accountType: accType,
      majorAccountId: accMajorId || 'shared',
      status: 'active',
      createdAt: Date.now(),
      createdBy: actorEmail,
    });
    setAccName('');
    setAccBank('');
    setAccCbu('');
    setAccBalance('');
    setAccType('banco');
    setAccMajorId('shared');
  };

  const handleSaveBankBalance = async (bankId: string) => {
    await updateDoc(doc(db, 'bank_accounts', bankId), {
      balance: Number(editingBankBalance || 0),
      updatedAt: Date.now(),
    });
    setEditingBankId(null);
    setEditingBankBalance('');
  };

  const handleSaveMpReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(String(mpBalanceInput).replace(',', '.'));
    if (Number.isNaN(numeric) || numeric < 0) return;
    setSavingMpRec(true);
    try {
      await setDoc(
        doc(db, 'settings', 'treasury'),
        {
          mpReconciledBalance: Math.round(numeric * 100) / 100,
          mpReconciledAt: Date.now(),
          mpReconciledBy: actorEmail,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      setEditingMpBalance(false);
    } finally {
      setSavingMpRec(false);
    }
  };

  const handleResetMpReconciliation = async () => {
    setSavingMpRec(true);
    try {
      await setDoc(
        doc(db, 'settings', 'treasury'),
        {
          mpReconciledBalance: 0,
          mpReconciledAt: 0,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      setEditingMpBalance(false);
    } finally {
      setSavingMpRec(false);
    }
  };

  const handleDeleteMajor = async (unit: MajorAccountSummary) => {
    const hasCenters = unit.costCenters.length > 0;
    const msg = hasCenters
      ? `¿Archivar la Cuenta Mayor "${unit.name}"? Sus ${unit.costCenters.length} centros de costo dejarán de verse en el tablero activo.`
      : `¿Eliminar la Cuenta Mayor "${unit.name}"?`;
    if (!window.confirm(msg)) return;
    if (hasCenters) {
      await updateDoc(doc(db, 'major_accounts', unit.id), {
        status: 'archived',
        updatedAt: Date.now(),
      });
    } else {
      await deleteDoc(doc(db, 'major_accounts', unit.id));
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs Globales del Ecosistema en Tiempo Real */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#0a2a5b]/20 bg-white/90 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Liquidez Real en Cuentas</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRefreshMp}
                disabled={mpData.loading}
                title="Sincronizar saldo Mercado Pago"
                className="p-1 rounded-md text-[#0a2a5b] hover:bg-[#0a2a5b]/10 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mpData.loading ? 'animate-spin' : ''}`} />
              </button>
              <Landmark className="w-4 h-4 text-[#0a2a5b]" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#0a2a5b] mt-2">
            {fmtMoney(treasury.physicalLiquidityTotal)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            MP: {fmtMoney(treasury.mpPhysicalLiquidity)} · Bancos/Cajas:{' '}
            {fmtMoney(treasury.manualAccountsLiquidity)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white/90 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Saldo Principal en Unidades</span>
            <Wallet className="w-4 h-4 text-[#0a2a5b]" />
          </div>
          <p className="text-2xl font-bold text-[#0a2a5b] mt-2">
            {fmtMoney(treasury.unitsMainBalanceTotal)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {treasury.majorAccountSummaries.length} cuenta(s) mayor(es) activa(s) · Libre sin comprometer
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white/90 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Disponible en Centros de Costo</span>
            <PiggyBank className="w-4 h-4 text-[#ff6b00]" />
          </div>
          <p className="text-2xl font-bold text-[#ff6b00] mt-2">
            {fmtMoney(treasury.unitsSubVaultsBalanceTotal)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {treasury.allCostCenterSummaries.length} sub-caja(s) · Patrimonio Unidades:{' '}
            {fmtMoney(treasury.unitsTotalEquity)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white/90 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Ingresos vs. Costos (Mes)</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg font-bold text-emerald-700">
              +{fmtMoney(treasury.currentMonthInflows)}
            </span>
            <span className="text-xs font-bold text-red-600">
              -{fmtMoney(treasury.currentMonthFixedSpent + treasury.currentMonthVariableSpent)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Fijos: {fmtMoney(treasury.currentMonthFixedSpent)} · Var:{' '}
            {fmtMoney(treasury.currentMonthVariableSpent)}
            {treasury.unassignedMovements.length > 0 && (
              <span className="ml-1.5 font-bold text-amber-700">
                · {treasury.unassignedMovements.length} sin conciliar
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Barra de Acciones Rápidas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white/80 p-3.5">
        <div>
          <h2 className="text-sm font-bold text-[#0a2a5b]">
            Control por Cuenta Mayor &amp; Sub-cajas de Centros de Costo
          </h2>
          <p className="text-[11px] text-slate-500">
            Creá tus Cuentas Mayores desde cero, separá presupuestos por Centro de Costo y auditá cada unidad en vivo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMajorModal('new')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" /> Nueva Cuenta Mayor
          </button>
          <button
            type="button"
            disabled={treasury.majorAccountSummaries.length === 0}
            onClick={() => setCcModal({ defaultMajorId: treasury.majorAccountSummaries[0]?.id })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff6b00] hover:bg-[#e55f00] disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition"
          >
            <Layers className="w-3.5 h-3.5" /> Asignar Centro de Costo
          </button>
          <button
            type="button"
            disabled={treasury.majorAccountSummaries.length < 2}
            onClick={() => setTransferModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-[#0a2a5b] text-xs font-bold cursor-pointer transition"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Transferir entre Unidades
          </button>
          <button
            type="button"
            onClick={() => setMovementModal({ defaultType: 'ingreso' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" /> Registrar Ingreso / Gasto
          </button>
        </div>
      </div>

      {/* Grilla Principal de Cuentas Mayores */}
      {treasury.majorAccountSummaries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#0a2a5b]/30 bg-white/75 p-10 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-full bg-[#0a2a5b]/10 flex items-center justify-center text-[#0a2a5b]">
            <Building2 className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-[#0a2a5b]">
            Todavía no creaste ninguna Cuenta Mayor
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Empezá creando tus Unidades de Negocio (por ejemplo <strong>TravelApp</strong>,{' '}
            <strong>TravelCab</strong>, <strong>Experience</strong> o <strong>Corporativo</strong>). Luego vas a poder asignarles Centros de Costo (como <em>Marketing</em> o <em>Promociones</em>), vincularles cobros automáticos de Mercado Pago y ver sus saldos separados en vivo.
          </p>
          <button
            type="button"
            onClick={() => setMajorModal('new')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Crear Primera Cuenta Mayor
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {treasury.majorAccountSummaries.map((unit) => (
            <div
              key={unit.id}
              className="rounded-2xl border border-slate-200/90 bg-white/90 shadow-xs overflow-hidden flex flex-col justify-between"
            >
              {/* Franja superior de color */}
              <div className="h-1.5 w-full" style={{ backgroundColor: unit.color || '#0a2a5b' }} />

              <div className="p-5 space-y-4">
                {/* Cabecera */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: unit.color || '#0a2a5b' }}
                      />
                      <h3 className="text-base font-bold text-[#0a2a5b] truncate">
                        {unit.name}
                      </h3>
                      {unit.code && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                          {unit.code}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-[#0a2a5b]/10 text-[#0a2a5b] text-[10px] font-bold">
                        {unit.currency}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Recaudadora: <strong className="text-slate-700">{getCollectorLabel(unit.linkedCollectorAccountId)}</strong>
                    </p>
                    {unit.autoSourceKeys && unit.autoSourceKeys.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {unit.autoSourceKeys.map((k) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold"
                          >
                            Auto: {k}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMajorModal(unit)}
                      title="Editar Cuenta Mayor"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#0a2a5b] hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMajor(unit)}
                      title="Archivar / Eliminar Cuenta Mayor"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Saldos de la Unidad */}
                <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50/90 border border-slate-200/70 p-3.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Saldo Principal Libre
                    </p>
                    <p
                      className={`text-lg font-bold mt-0.5 ${
                        unit.mainAvailableBalance < 0 ? 'text-red-600' : 'text-[#0a2a5b]'
                      }`}
                    >
                      {fmtMoney(unit.mainAvailableBalance, unit.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      En Sub-cajas (CC)
                    </p>
                    <p className="text-lg font-bold text-[#ff6b00] mt-0.5">
                      {fmtMoney(unit.subVaultsAvailableBalance, unit.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Total Unidad
                    </p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">
                      {fmtMoney(unit.totalUnitBalance, unit.currency)}
                    </p>
                  </div>
                </div>

                {/* Métricas de flujo de la unidad */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border-b border-slate-100 pb-3">
                  <span>
                    Ingresos:{' '}
                    <strong className="text-emerald-700">
                      +{fmtMoney(unit.inflows + unit.transfersIn, unit.currency)}
                    </strong>
                  </span>
                  <span>
                    Costos Fijos:{' '}
                    <strong className="text-slate-800">
                      -{fmtMoney(unit.fixedCostsSpent, unit.currency)}
                    </strong>
                  </span>
                  <span>
                    Costos Var./Op.:{' '}
                    <strong className="text-slate-800">
                      -{fmtMoney(unit.variableCostsSpent + unit.transfersOut, unit.currency)}
                    </strong>
                  </span>
                </div>

                {/* Lista de Centros de Costo (Sub-cajas) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Centros de Costo ({unit.costCenters.length})
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setMovementModal({ defaultType: 'egreso', defaultMajorId: unit.id })
                        }
                        className="text-[11px] font-bold text-slate-600 hover:text-[#0a2a5b] cursor-pointer"
                      >
                        - Gasto directo
                      </button>
                      <button
                        type="button"
                        onClick={() => setCcModal({ defaultMajorId: unit.id })}
                        className="text-[11px] font-bold text-[#ff6b00] hover:underline cursor-pointer"
                      >
                        + Centro de Costo
                      </button>
                    </div>
                  </div>

                  {unit.costCenters.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic py-2">
                      Sin Centros de Costo asignados en {unit.name}.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {unit.costCenters.map((cc) => {
                        const overBudget = cc.availableBalance < 0;
                        return (
                          <div
                            key={cc.id}
                            className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#0a2a5b] truncate">
                                  {unit.name} / {cc.name}
                                  {cc.periodLabel ? (
                                    <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                                      ({cc.periodLabel})
                                    </span>
                                  ) : null}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span
                                  className={`text-xs font-bold ${
                                    overBudget ? 'text-red-600' : 'text-emerald-700'
                                  }`}
                                >
                                  Disp. {fmtMoney(cc.availableBalance, unit.currency)}
                                </span>
                                <span className="text-[10px] text-slate-400 ml-1">
                                  / {fmtMoney(cc.allocatedAmount, unit.currency)}
                                </span>
                              </div>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  overBudget
                                    ? 'bg-red-500'
                                    : cc.utilizationPct >= 80
                                      ? 'bg-amber-500'
                                      : 'bg-[#0a2a5b]'
                                }`}
                                style={{ width: `${Math.min(100, cc.utilizationPct)}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span>
                                Consumido: {fmtMoney(cc.spentAmount, unit.currency)} ({cc.utilizationPct}%)
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setCcActionModal({ mode: 'fund', cc })}
                                  className="font-bold text-[#0a2a5b] hover:underline cursor-pointer"
                                >
                                  + Fondear
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCcActionModal({ mode: 'return', cc })}
                                  className="font-bold text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                                >
                                  ↩ Devolver
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCcActionModal({ mode: 'spend', cc })}
                                  className="font-bold text-red-600 hover:underline cursor-pointer"
                                >
                                  - Imputar Gasto
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bandeja de Movimientos por Conciliar (Ingresos o Gastos sin Cuenta Mayor) */}
      {treasury.unassignedMovements.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-amber-900">
                  Movimientos sin Cuenta Mayor asignada ({treasury.unassignedMovements.length})
                </h3>
                <p className="text-[11px] text-amber-800/80">
                  Neto sin asignar: <strong>{fmtMoney(treasury.unassignedNetBalance)}</strong>. Asigná cada movimiento a su Unidad de Negocio o vinculá etiquetas automáticas en tus Cuentas Mayores.
                </p>
              </div>
            </div>
            {onGoToBudgetsAndCosts && (
              <button
                type="button"
                onClick={onGoToBudgetsAndCosts}
                className="text-xs font-bold text-[#0a2a5b] hover:underline cursor-pointer shrink-0"
              >
                Ver Costos y Presupuestos →
              </button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-amber-200/80 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-50/60 text-amber-950 border-b border-amber-100">
                <tr>
                  <th className="py-2.5 px-3 font-bold">Fecha</th>
                  <th className="py-2.5 px-3 font-bold">Concepto / Origen</th>
                  <th className="py-2.5 px-3 font-bold text-right">Monto</th>
                  <th className="py-2.5 px-3 font-bold">Asignar a Cuenta Mayor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {treasury.unassignedMovements.slice(0, 15).map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(mov.dateMs).toLocaleDateString('es-AR')}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-800">{mov.concept}</p>
                      <p className="text-[10px] text-slate-400">
                        {mov.sourceCollection} · {mov.businessUnit || mov.category || 'Sin etiqueta'}
                      </p>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                        mov.type === 'ingreso' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {mov.type === 'ingreso' ? '+' : '-'}
                      {fmtMoney(mov.amount, mov.currency)}
                    </td>
                    <td className="py-2.5 px-3">
                      {majorAccounts.length === 0 ? (
                        <span className="text-[11px] text-slate-400">Creá una Cuenta Mayor primero</span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={assignSelections[mov.id] || ''}
                            onChange={(e) =>
                              setAssignSelections((prev) => ({ ...prev, [mov.id]: e.target.value }))
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold outline-none"
                          >
                            <option value="">Elegir Cuenta Mayor...</option>
                            {majorAccounts
                              .filter((m) => m.status !== 'archived')
                              .map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={!assignSelections[mov.id] || savingId === mov.id}
                            onClick={() => handleAssignMovement(mov)}
                            className="px-2.5 py-1 rounded-lg bg-[#0a2a5b] disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {savingId === mov.id ? '...' : 'Asignar'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cuentas Recaudadoras Físicas/Digitales y Preparación Multi-Cuenta MP */}
      <div className="space-y-4 pt-2 border-t border-slate-200/80">
        <div>
          <h3 className="text-sm font-bold text-[#0a2a5b]">
            Cuentas Recaudadoras &amp; Preparación Multi-Cuenta Mercado Pago
          </h3>
          <p className="text-[11px] text-slate-500">
            Hoy operás con tu cuenta principal de Mercado Pago y podés ver cómo se reparten sus fondos entre unidades. Cuando conectes nuevas cuentas MP por unidad, aparecerán activas automáticamente aquí.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Tarjeta Oficial Mercado Pago */}
          <div className="rounded-xl border border-[#0a2a5b]/25 bg-white/95 p-5 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0a2a5b]">
                  Mercado Pago Oficial
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMpBalanceInput(String(treasury.mpEffectiveAvailable));
                      setEditingMpBalance((prev) => !prev);
                    }}
                    title="Conciliar saldo real de tu billetera Mercado Pago"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0a2a5b] cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" /> Conciliar
                  </button>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      !mpData.connected && !treasury.mpIsReconciled
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : mpData.isTestUser
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {!mpData.connected && !treasury.mpIsReconciled
                      ? '● Desconectado'
                      : mpData.isTestUser
                        ? '● Sandbox'
                        : '● En vivo · Producción'}
                  </span>
                </div>
              </div>

              {editingMpBalance ? (
                <form onSubmit={handleSaveMpReconciliation} className="mt-2.5 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={mpBalanceInput}
                      onChange={(e) => setMpBalanceInput(e.target.value)}
                      placeholder="Saldo real en MP (ej: 38.85)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#0a2a5b]/30 text-xs font-bold text-[#0a2a5b] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingMpRec}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0a2a5b] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingMpRec ? '...' : 'Guardar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMpBalance(false)}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-500 text-xs font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>Fija el saldo real actual y suma/resta automático desde ahora.</span>
                    {treasury.mpIsReconciled && (
                      <button
                        type="button"
                        onClick={handleResetMpReconciliation}
                        className="text-rose-600 font-bold hover:underline cursor-pointer ml-2 shrink-0"
                      >
                        Restablecer
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <>
                  <p className="text-2xl font-bold text-[#0a2a5b] mt-2">
                    {fmtMoney(treasury.mpEffectiveAvailable)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {mpData.error && !treasury.mpIsReconciled
                      ? mpData.error
                      : treasury.mpIsReconciled
                        ? `Saldo real conciliado${
                            treasury.mpPostReconciliationInflows > 0
                              ? ` · +${fmtMoney(treasury.mpPostReconciliationInflows)} cobros`
                              : ''
                          }${
                            treasury.mpOutflowsDeducted > 0
                              ? ` · -${fmtMoney(treasury.mpOutflowsDeducted)} egresos`
                              : ''
                          } · Se actualiza solo`
                        : mpData.connected
                          ? mpData.balanceSource === 'mp_approved_payments'
                            ? `Cobros netos MP (${fmtMoney(treasury.mpRawApiAvailable)})${
                                treasury.mpOutflowsDeducted > 0
                                  ? ` − Egresos (${fmtMoney(treasury.mpOutflowsDeducted)})`
                                  : ''
                              } · Tocá 'Conciliar' si retiraste fondos desde la app MP`
                            : `${mpData.nickname || 'Cuenta MP'} ${
                                mpData.collectorId ? `· ID ${mpData.collectorId}` : ''
                              }${mpData.unavailable > 0 ? ` · A liberar: ${fmtMoney(mpData.unavailable)}` : ''}`
                          : 'Conectando con API de Mercado Pago...'}
                  </p>
                </>
              )}
            </div>

            {/* Partición contable en vivo dentro de MP */}
            {treasury.mpPartitionByUnit.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Separación interna por Unidad en MP
                </p>
                {treasury.mpPartitionByUnit.map((part) => (
                  <div
                    key={part.majorAccountId}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: part.color }}
                      />
                      {part.name}
                    </span>
                    <span className="font-bold text-[#0a2a5b]">
                      {fmtMoney(part.unitTotalBalance)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Ranuras Multi-Cuenta MP futuras */}
            {mpData.unitCollectors && mpData.unitCollectors.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100 space-y-1">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Ranuras Multi-Cuenta MP ({mpData.unitCollectors.filter((s) => s.connected && !s.isSharedWithPrimary).length} dedicada/s)
                </p>
                {mpData.unitCollectors.map((slot) => (
                  <div
                    key={slot.slotId}
                    className="flex items-center justify-between text-[10px] text-slate-600 gap-2"
                  >
                    <span className="truncate">{slot.label}</span>
                    <span
                      className={`font-bold shrink-0 ${
                        !slot.configured
                          ? 'text-slate-400'
                          : slot.isSharedWithPrimary
                            ? 'text-sky-700'
                            : slot.connected
                              ? 'text-emerald-700'
                              : 'text-rose-600'
                      }`}
                    >
                      {!slot.configured
                        ? 'Pendiente token'
                        : slot.isSharedWithPrimary
                          ? 'Comparte principal'
                          : slot.connected
                            ? fmtMoney(slot.availableBalance)
                            : 'Error'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cuentas Bancarias / Billeteras / Cajas Manuales */}
          {bankAccounts.map((acc) => {
            const ownerUnit = majorAccounts.find((m) => m.id === acc.majorAccountId);
            return (
              <div
                key={acc.id}
                className="rounded-xl border border-slate-200/90 bg-white/85 p-5 flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0a2a5b] truncate">{acc.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBankId(acc.id);
                          setEditingBankBalance(String(acc.balance));
                        }}
                        className="text-slate-400 hover:text-[#0a2a5b] cursor-pointer"
                        title="Actualizar saldo"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDoc(doc(db, 'bank_accounts', acc.id))}
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                        title="Eliminar cuenta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {acc.bank || acc.accountType || 'Cuenta'} {acc.cbu ? `· ${acc.cbu}` : ''}
                  </p>

                  {editingBankId === acc.id ? (
                    <div className="flex items-center gap-2 mt-3">
                      <input
                        type="number"
                        step="0.01"
                        value={editingBankBalance}
                        onChange={(e) => setEditingBankBalance(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveBankBalance(acc.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0a2a5b] text-white text-xs font-bold cursor-pointer"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <p className="text-2xl font-bold text-[#0a2a5b] mt-3">
                      {fmtMoney(acc.balance, acc.currency || 'ARS')}
                    </p>
                  )}
                </div>

                <p className="text-[10px] font-semibold text-slate-500 pt-2 border-t border-slate-100">
                  Asignación:{' '}
                  <span className="text-[#0a2a5b]">
                    {ownerUnit ? ownerUnit.name : 'Compartida del Ecosistema'}
                  </span>
                </p>
              </div>
            );
          })}
        </div>

        {/* Formulario agregar cuenta bancaria / caja / billetera */}
        <form
          onSubmit={handleAddBankAccount}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 bg-white/80 border border-slate-200/90 rounded-xl p-4"
        >
          <input
            type="text"
            value={accName}
            onChange={(e) => setAccName(e.target.value)}
            placeholder="Nombre (ej. Galicia / MP Cab)"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <select
            value={accType}
            onChange={(e) => setAccType(e.target.value as any)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          >
            <option value="banco">Banco</option>
            <option value="mercadopago">Mercado Pago Unidad</option>
            <option value="billetera">Billetera Digital</option>
            <option value="efectivo">Caja Efectivo</option>
          </select>
          <input
            type="text"
            value={accBank}
            onChange={(e) => setAccBank(e.target.value)}
            placeholder="Entidad / Sucursal"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={accCbu}
            onChange={(e) => setAccCbu(e.target.value)}
            placeholder="CBU / CVU / Alias"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <select
            value={accMajorId}
            onChange={(e) => setAccMajorId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          >
            <option value="shared">Compartida Ecosistema</option>
            {majorAccounts
              .filter((m) => m.status !== 'archived')
              .map((m) => (
                <option key={m.id} value={m.id}>
                  Exclusiva: {m.name}
                </option>
              ))}
          </select>
          <input
            type="number"
            step="0.01"
            value={accBalance}
            onChange={(e) => setAccBalance(e.target.value)}
            placeholder="Saldo inicial $"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Agregar Cuenta
          </button>
        </form>
      </div>

      {/* Modales */}
      {majorModal && (
        <MajorAccountModal
          initial={majorModal === 'new' ? undefined : majorModal}
          collectorOptions={collectorOptions}
          actorEmail={actorEmail}
          onClose={() => setMajorModal(null)}
        />
      )}

      {ccModal && (
        <CreateCostCenterModal
          majorAccounts={treasury.majorAccountSummaries}
          defaultMajorId={ccModal.defaultMajorId}
          actorEmail={actorEmail}
          onClose={() => setCcModal(null)}
        />
      )}

      {ccActionModal && (
        <CostCenterActionModal
          mode={ccActionModal.mode}
          cc={ccActionModal.cc}
          actorEmail={actorEmail}
          branches={branches}
          onClose={() => setCcActionModal(null)}
        />
      )}

      {transferModal && (
        <UnitTransferModal
          majorAccounts={treasury.majorAccountSummaries}
          actorEmail={actorEmail}
          onClose={() => setTransferModal(false)}
        />
      )}

      {movementModal && (
        <QuickMovementModal
          majorAccounts={treasury.majorAccountSummaries}
          bankAccounts={bankAccounts}
          collectorOptions={collectorOptions}
          branches={branches}
          defaultType={movementModal.defaultType}
          defaultMajorId={movementModal.defaultMajorId}
          defaultCcId={movementModal.defaultCcId}
          actorEmail={actorEmail}
          onClose={() => setMovementModal(null)}
        />
      )}
    </div>
  );
}

// ── Modal: Crear / Editar Cuenta Mayor ─────────────────────────────────────────
function MajorAccountModal({
  initial,
  collectorOptions,
  actorEmail,
  onClose,
}: {
  initial?: MajorAccount;
  collectorOptions: Array<{ id: string; label: string }>;
  actorEmail: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name || '');
  const [code, setCode] = useState(initial?.code || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [openingBalance, setOpeningBalance] = useState(String(initial?.openingBalance ?? '0'));
  const [currency, setCurrency] = useState<EcosystemCurrency>(initial?.currency || 'ARS');
  const [color, setColor] = useState(initial?.color || MAJOR_ACCOUNT_COLORS[0]);
  const [linkedCollector, setLinkedCollector] = useState(
    initial?.linkedCollectorAccountId || 'mp_primary'
  );
  const [autoSources, setAutoSources] = useState<AutoSourceKey[]>(
    initial?.autoSourceKeys || []
  );
  const [saving, setSaving] = useState(false);

  const toggleSource = (key: AutoSourceKey) => {
    setAutoSources((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const now = Date.now();
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        description: description.trim(),
        openingBalance: Number(openingBalance || 0),
        currency,
        color,
        linkedCollectorAccountId: linkedCollector,
        autoSourceKeys: autoSources,
        status: 'active',
        updatedAt: now,
      };

      if (initial) {
        await updateDoc(doc(db, 'major_accounts', initial.id), payload);
      } else {
        await addDoc(collection(db, 'major_accounts'), {
          ...payload,
          createdAt: now,
          createdBy: actorEmail,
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
            {initial ? `Editar Cuenta Mayor · ${initial.name}` : 'Nueva Cuenta Mayor (Unidad de Negocio)'}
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nombre de la Cuenta Mayor</label>
              <input
                required
                className={inputCls}
                placeholder="Ej: TravelApp, TravelCab, Experience..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Código (opcional)</label>
              <input
                className={inputCls}
                placeholder="Ej: CM-01"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={labelCls}>Saldo Inicial / Apertura</label>
              <input
                type="number"
                step="0.01"
                className={inputCls}
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Moneda</label>
              <select
                className={inputCls}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as EcosystemCurrency)}
              >
                <option value="ARS">ARS ($)</option>
                <option value="USD">USD (U$D)</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Cuenta Recaudadora Principal Vinculada</label>
            <select
              className={inputCls}
              value={linkedCollector}
              onChange={(e) => setLinkedCollector(e.target.value)}
            >
              {collectorOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-slate-400 mt-1">
              Cuando habilites nuevas cuentas de Mercado Pago o bancos propios, podés reasignar la recaudadora aquí en cualquier momento.
            </p>
          </div>

          <div>
            <label className={labelCls}>
              Cobros automáticos que acreditan en esta Cuenta Mayor (opcional)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              {(Object.keys(AUTO_SOURCE_LABELS) as AutoSourceKey[]).map((key) => {
                const active = autoSources.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSource(key)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-[11px] font-bold cursor-pointer transition ${
                      active
                        ? 'bg-[#0a2a5b]/10 border-[#0a2a5b] text-[#0a2a5b]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-[#0a2a5b]' : 'text-slate-300'
                      }`}
                    />
                    <span className="truncate">{AUTO_SOURCE_LABELS[key]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelCls}>Color Identificatorio</label>
            <div className="flex items-center gap-2">
              {MAJOR_ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full cursor-pointer border-2 transition ${
                    color === c ? 'border-slate-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>Notas / Descripción (opcional)</label>
            <input
              className={inputCls}
              placeholder="Ej: Unidad de movilidad urbana y traslados"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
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
              {saving ? 'Guardando...' : initial ? 'Guardar Cambios' : 'Crear Cuenta Mayor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Crear Centro de Costo (Sub-caja Directa) ────────────────────────────
function CreateCostCenterModal({
  majorAccounts,
  defaultMajorId,
  actorEmail,
  onClose,
}: {
  majorAccounts: MajorAccountSummary[];
  defaultMajorId?: string;
  actorEmail: string;
  onClose: () => void;
}) {
  const [majorAccountId, setMajorAccountId] = useState(
    defaultMajorId || majorAccounts[0]?.id || ''
  );
  const [name, setName] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [allocatedAmount, setAllocatedAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedUnit = majorAccounts.find((m) => m.id === majorAccountId);
  const numericAmount = Math.max(0, Number(allocatedAmount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!majorAccountId || !name.trim()) return;
    setSaving(true);
    try {
      const now = Date.now();
      const ccRef = await addDoc(collection(db, 'cost_centers'), {
        majorAccountId,
        name: name.trim(),
        periodLabel: periodLabel.trim(),
        allocatedAmount: numericAmount,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        createdBy: actorEmail,
      });

      if (numericAmount > 0 && selectedUnit) {
        await addDoc(collection(db, 'transactions'), {
          date: now,
          concept: `Asignación a Centro de Costo: ${selectedUnit.name} / ${name.trim()}`,
          kind: 'budget_allocation',
          type: 'egreso',
          costCategory: 'operativo',
          amount: numericAmount,
          currency: selectedUnit.currency,
          majorAccountId: selectedUnit.id,
          majorAccountName: selectedUnit.name,
          businessUnit: selectedUnit.name,
          costCenterId: ccRef.id,
          costCenterName: name.trim(),
          status: 'completado',
          userEmail: actorEmail,
          branchName: 'Tesorería Ecosistema',
        });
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
          <h3 className="text-base font-bold text-[#0a2a5b]">
            Asignar Centro de Costo (Sub-caja)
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
          <div>
            <label className={labelCls}>Cuenta Mayor (Unidad Origen)</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Centro de Costo</label>
              <input
                required
                className={inputCls}
                placeholder="Ej: Marketing, Promociones..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Período / Etiqueta (opcional)</label>
              <input
                className={inputCls}
                placeholder="Ej: Diciembre 2026"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>
              Monto a separar desde {selectedUnit?.name || 'la Unidad'}
            </label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              placeholder="Ej: 100000"
              value={allocatedAmount}
              onChange={(e) => setAllocatedAmount(e.target.value)}
            />
            {selectedUnit && (
              <p className="text-[11px] text-slate-500 mt-1.5">
                Al confirmar, el Saldo Principal Libre de <strong>{selectedUnit.name}</strong> pasará a{' '}
                <strong
                  className={
                    selectedUnit.mainAvailableBalance - numericAmount < 0
                      ? 'text-red-600'
                      : 'text-[#0a2a5b]'
                  }
                >
                  {fmtMoney(selectedUnit.mainAvailableBalance - numericAmount, selectedUnit.currency)}
                </strong>{' '}
                y la sub-caja quedará con {fmtMoney(numericAmount, selectedUnit.currency)} disponibles.
              </p>
            )}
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
              className="flex-1 py-2.5 rounded-lg bg-[#ff6b00] hover:bg-[#e55f00] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Separando fondos...' : 'Separar Presupuesto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Acciones sobre Centro de Costo (Fondear / Devolver / Imputar Gasto) ─
function CostCenterActionModal({
  mode,
  cc,
  actorEmail,
  branches,
  onClose,
}: {
  mode: 'fund' | 'return' | 'spend';
  cc: CostCenterSummary;
  actorEmail: string;
  branches: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [costCategory, setCostCategory] = useState<CostClassification>('variable');
  const [saving, setSaving] = useState(false);

  const numericAmount = Math.max(0, Number(amount || 0));

  const title =
    mode === 'fund'
      ? `Ampliar Sub-caja · ${cc.majorAccountName} / ${cc.name}`
      : mode === 'return'
        ? `Devolver a Cuenta Mayor · ${cc.majorAccountName} / ${cc.name}`
        : `Imputar Gasto en ${cc.majorAccountName} / ${cc.name}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) return;
    setSaving(true);
    try {
      const now = Date.now();
      if (mode === 'fund') {
        await updateDoc(doc(db, 'cost_centers', cc.id), {
          allocatedAmount: Number(cc.allocatedAmount || 0) + numericAmount,
          updatedAt: now,
        });
        await addDoc(collection(db, 'transactions'), {
          date: now,
          concept: concept.trim() || `Ampliación presupuesto: ${cc.majorAccountName} / ${cc.name}`,
          kind: 'budget_allocation',
          type: 'egreso',
          costCategory: 'operativo',
          amount: numericAmount,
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
      } else if (mode === 'return') {
        const maxReturn = Math.max(0, cc.availableBalance);
        const finalReturn = Math.min(numericAmount, maxReturn);
        if (finalReturn <= 0) return;
        await updateDoc(doc(db, 'cost_centers', cc.id), {
          allocatedAmount: Math.max(cc.spentAmount, Number(cc.allocatedAmount || 0) - finalReturn),
          updatedAt: now,
        });
        await addDoc(collection(db, 'transactions'), {
          date: now,
          concept: concept.trim() || `Devolución a Unidad: ${cc.majorAccountName} / ${cc.name}`,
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
      } else {
        await addDoc(collection(db, 'transactions'), {
          date: now,
          concept: concept.trim() || `Gasto ${cc.name}`,
          kind: 'standard',
          type: 'egreso',
          costCategory,
          amount: numericAmount,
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
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-sm font-bold text-[#0a2a5b]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 flex items-center justify-between">
            <span>Disponible actual en sub-caja:</span>
            <strong className="text-[#0a2a5b]">{fmtMoney(cc.availableBalance)}</strong>
          </div>

          {mode === 'spend' && (
            <>
              <div>
                <label className={labelCls}>Concepto del Gasto</label>
                <input
                  required
                  className={inputCls}
                  placeholder="Ej: Pauta Meta Ads Tucumán"
                  value={concept}
                  onChange={(e) => setConcept(e.target.value)}
                />
              </div>
              <div>
                <label className={labelCls}>Tipo de Costo</label>
                <select
                  className={inputCls}
                  value={costCategory}
                  onChange={(e) => setCostCategory(e.target.value as CostClassification)}
                >
                  <option value="variable">Costo Variable</option>
                  <option value="fijo">Costo Fijo</option>
                  <option value="operativo">Operativo General</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className={labelCls}>
              {mode === 'fund'
                ? 'Monto adicional a separar de la Unidad'
                : mode === 'return'
                  ? `Monto a devolver (máx. ${fmtMoney(Math.max(0, cc.availableBalance))})`
                  : 'Monto del gasto (descuenta de esta sub-caja)'}
            </label>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              max={mode === 'return' ? Math.max(0.01, cc.availableBalance) : undefined}
              className={inputCls}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          {mode !== 'spend' && (
            <div>
              <label className={labelCls}>Nota (opcional)</label>
              <input
                className={inputCls}
                placeholder="Motivo del ajuste presupuestario"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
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
              {saving ? 'Procesando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Transferencia Interna entre Cuentas Mayores ─────────────────────────
function UnitTransferModal({
  majorAccounts,
  actorEmail,
  onClose,
}: {
  majorAccounts: MajorAccountSummary[];
  actorEmail: string;
  onClose: () => void;
}) {
  const [fromId, setFromId] = useState(majorAccounts[0]?.id || '');
  const [toId, setToId] = useState(majorAccounts[1]?.id || majorAccounts[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount || 0);
    if (!fromId || !toId || fromId === toId || numeric <= 0) return;
    const fromAcc = majorAccounts.find((m) => m.id === fromId);
    const toAcc = majorAccounts.find((m) => m.id === toId);
    if (!fromAcc || !toAcc) return;

    setSaving(true);
    try {
      await addDoc(collection(db, 'transactions'), {
        date: Date.now(),
        concept: concept.trim() || `Transferencia interna: ${fromAcc.name} → ${toAcc.name}`,
        kind: 'unit_transfer',
        type: 'egreso',
        costCategory: 'operativo',
        amount: numeric,
        currency: fromAcc.currency,
        fromMajorAccountId: fromAcc.id,
        toMajorAccountId: toAcc.id,
        majorAccountId: fromAcc.id,
        majorAccountName: `${fromAcc.name} → ${toAcc.name}`,
        businessUnit: fromAcc.name,
        status: 'completado',
        userEmail: actorEmail,
        branchName: 'Tesorería Ecosistema',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-base font-bold text-[#0a2a5b]">
            Transferencia Interna entre Unidades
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
          <div>
            <label className={labelCls}>Cuenta Mayor Origen</label>
            <select
              className={inputCls}
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
            >
              {majorAccounts.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (Libre: {fmtMoney(m.mainAvailableBalance, m.currency)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Cuenta Mayor Destino</label>
            <select
              className={inputCls}
              value={toId}
              onChange={(e) => setToId(e.target.value)}
            >
              {majorAccounts.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (Libre: {fmtMoney(m.mainAvailableBalance, m.currency)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Monto</label>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              className={inputCls}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div>
            <label className={labelCls}>Motivo / Concepto</label>
            <input
              className={inputCls}
              placeholder="Ej: Fondeo operativo semanal"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
            />
          </div>

          {fromId === toId && (
            <p className="text-[11px] font-bold text-red-600">
              Elegí una Cuenta Mayor de destino distinta al origen.
            </p>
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
              disabled={saving || fromId === toId}
              className="flex-1 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Transfiriendo...' : 'Confirmar Transferencia'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal: Registrar Ingreso / Gasto Unificado ─────────────────────────────────
function QuickMovementModal({
  majorAccounts,
  bankAccounts,
  collectorOptions,
  branches,
  defaultType = 'ingreso',
  defaultMajorId,
  defaultCcId,
  actorEmail,
  onClose,
}: {
  majorAccounts: MajorAccountSummary[];
  bankAccounts: CollectorAccount[];
  collectorOptions: Array<{ id: string; label: string }>;
  branches: { id: string; name: string }[];
  defaultType?: 'ingreso' | 'egreso';
  defaultMajorId?: string;
  defaultCcId?: string;
  actorEmail: string;
  onClose: () => void;
}) {
  const [type, setType] = useState<'ingreso' | 'egreso'>(defaultType);
  const [costCategory, setCostCategory] = useState<CostClassification>('variable');
  const [majorAccountId, setMajorAccountId] = useState(
    defaultMajorId || majorAccounts[0]?.id || ''
  );
  const [costCenterId, setCostCenterId] = useState(defaultCcId || '');
  const [fundingAccountId, setFundingAccountId] = useState('mp_primary');
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedMajor = majorAccounts.find((m) => m.id === majorAccountId);
  const availableCcs = selectedMajor?.costCenters || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount || 0);
    if (!concept.trim() || numeric <= 0) return;
    const selectedCc = availableCcs.find((c) => c.id === costCenterId);

    setSaving(true);
    try {
      await addDoc(collection(db, 'transactions'), {
        date: Date.now(),
        concept: concept.trim(),
        kind: 'standard',
        type,
        costCategory: type === 'ingreso' ? 'operativo' : costCategory,
        amount: numeric,
        currency: selectedMajor?.currency || 'ARS',
        majorAccountId: selectedMajor?.id || null,
        majorAccountName: selectedMajor?.name || 'General',
        businessUnit: selectedMajor?.name || 'General',
        costCenterId: type === 'egreso' && selectedCc ? selectedCc.id : null,
        costCenterName: type === 'egreso' && selectedCc ? selectedCc.name : null,
        fundingAccountId,
        status: 'completado',
        userEmail: actorEmail,
        branchName: branches[0]?.name || 'General',
      });
      const matchedBank = bankAccounts.find((b) => b.id === fundingAccountId);
      if (matchedBank) {
        await updateDoc(doc(db, 'bank_accounts', matchedBank.id), {
          balance: increment(type === 'ingreso' ? numeric : -numeric),
          updatedAt: Date.now(),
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
          <h3 className="text-base font-bold text-[#0a2a5b]">
            Registrar Movimiento Financiero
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('ingreso')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                type === 'ingreso'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> Ingreso
            </button>
            <button
              type="button"
              onClick={() => setType('egreso')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                type === 'egreso'
                  ? 'bg-red-50 border-red-500 text-red-700'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> Gasto / Egreso
            </button>
          </div>

          <div>
            <label className={labelCls}>Concepto</label>
            <input
              required
              className={inputCls}
              placeholder={
                type === 'ingreso'
                  ? 'Ej: Cobro cliente corporativo'
                  : 'Ej: Pauta Meta Ads / Alquiler'
              }
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Cuenta Mayor (Unidad)</label>
              <select
                className={inputCls}
                value={majorAccountId}
                onChange={(e) => {
                  setMajorAccountId(e.target.value);
                  setCostCenterId('');
                }}
              >
                {majorAccounts.length === 0 && <option value="">Sin Cuenta Mayor</option>}
                {majorAccounts.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Monto</label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                className={inputCls}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          {type === 'egreso' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Centro de Costo (Sub-caja)</label>
                <select
                  className={inputCls}
                  value={costCenterId}
                  onChange={(e) => setCostCenterId(e.target.value)}
                >
                  <option value="">Directo de la Unidad (Sin CC)</option>
                  {availableCcs.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.name} (Disp: {fmtMoney(cc.availableBalance)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Clasificación del Costo</label>
                <select
                  className={inputCls}
                  value={costCategory}
                  onChange={(e) => setCostCategory(e.target.value as CostClassification)}
                >
                  <option value="variable">Costo Variable</option>
                  <option value="fijo">Costo Fijo</option>
                  <option value="operativo">Operativo</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className={labelCls}>Cuenta Física / Digital</label>
            <select
              className={inputCls}
              value={fundingAccountId}
              onChange={(e) => setFundingAccountId(e.target.value)}
            >
              {collectorOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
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
              {saving ? 'Guardando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
