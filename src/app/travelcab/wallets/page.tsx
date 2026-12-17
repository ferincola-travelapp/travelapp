'use client';

import React, { useEffect, useState } from 'react';
import {
  Gift,
  Wallet,
  Sparkles,
  Plus,
  Trash2,
  Save,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Calendar,
  Clock,
  Users,
  Coins,
  ArrowDownCircle,
  ArrowUpCircle,
} from 'lucide-react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { PrepaidPack, TravelCabPromotion, VehicleCategory } from '@/types/logistics';
import { DEFAULT_PREPAID_PACKS } from '@/lib/travelcab-pricing';

type ConsoleTab = 'promos' | 'packs' | 'wallets';

const DAYS_OPTIONS = [
  'Todos los días',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

function formatArs(val: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(val || 0));
}

export default function TravelCabWalletsAndPromosPage() {
  const [activeTab, setActiveTab] = useState<ConsoleTab>('promos');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Categorías dinámicas para filtros de promos
  const [categories, setCategories] = useState<VehicleCategory[]>([]);

  // Tab 1: Promociones Sorpresa Sectorizadas
  const [promotions, setPromotions] = useState<TravelCabPromotion[]>([]);
  const [savingPromos, setSavingPromos] = useState(false);
  const [promoForm, setPromoForm] = useState<TravelCabPromotion>({
    id: '',
    name: '',
    modalTitle: '¡Sorpresa! Viajá con Descuento 🎉',
    modalMessage: '¡Felicitaciones! En este horario tenés un {pct}% de descuento pagando en efectivo.',
    discountPct: 8,
    enabled: true,
    paymentMethods: ['Efectivo'],
    specificDate: '',
    startDate: '',
    endDate: '',
    daysOfWeek: ['Todos los días'],
    startTime: '',
    endTime: '',
    targetGender: 'all',
    birthdayOnly: false,
    minAge: null,
    maxAge: null,
    categories: ['all'],
  });

  // Tab 2: Packs Prepagos con Bonificación
  const [packs, setPacks] = useState<PrepaidPack[]>(DEFAULT_PREPAID_PACKS);
  const [savingPacks, setSavingPacks] = useState(false);
  const [packForm, setPackForm] = useState<PrepaidPack>({
    id: '',
    name: '',
    description: '',
    priceArs: 20000,
    bonusPct: 10,
    creditArs: 22000,
    badge: '+10% REGALO',
    active: true,
    order: 1,
  });

  // Tab 3: Gestión de Billeteras de Usuarios (Efectivo, Devoluciones, Deudas)
  const [userSearch, setUserSearch] = useState('');
  const [usersList, setUsersList] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [userTxs, setUserTxs] = useState<any[]>([]);
  const [loadingTxs, setLoadingTxs] = useState(false);

  const [adjustAction, setAdjustAction] = useState<'credit_cash' | 'refund' | 'debit' | 'clear_debt'>('credit_cash');
  const [adjustChannel, setAdjustChannel] = useState<'Efectivo' | 'Transferencia' | 'Ajuste Interno'>('Efectivo');
  const [adjustAmount, setAdjustAmount] = useState<string>('20000');
  const [adjustBonusPct, setAdjustBonusPct] = useState<string>('10');
  const [adjustPackName, setAdjustPackName] = useState<string>('');
  const [adjustNote, setAdjustNote] = useState<string>('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const notify = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  useEffect(() => {
    const unsubCats = onSnapshot(collection(db, 'categories'), (snap) => {
      setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as VehicleCategory));
    });
    const unsubPromos = onSnapshot(doc(db, 'system_config', 'travelcab_promotions'), (snap) => {
      if (snap.exists() && Array.isArray(snap.data()?.promotions)) {
        setPromotions(snap.data().promotions);
      }
    });
    const unsubPacks = onSnapshot(doc(db, 'system_config', 'travelcab_prepaid_packs'), (snap) => {
      if (snap.exists() && Array.isArray(snap.data()?.packs) && snap.data().packs.length > 0) {
        setPacks(snap.data().packs);
      }
    });
    return () => {
      unsubCats();
      unsubPromos();
      unsubPacks();
    };
  }, []);

  // --- PROMOCIONES CRUD ---
  const persistPromotions = async (next: TravelCabPromotion[]) => {
    setSavingPromos(true);
    try {
      await setDoc(
        doc(db, 'system_config', 'travelcab_promotions'),
        { promotions: next, updatedAt: Date.now() },
        { merge: true }
      );
      notify('ok', 'Promociones guardadas y activadas en tiempo real para la app Pasajero.');
    } catch (err: any) {
      notify('err', err?.message || 'Error guardando promociones.');
    } finally {
      setSavingPromos(false);
    }
  };

  const handleSavePromoForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm.name.trim() || Number(promoForm.discountPct) <= 0) {
      notify('err', 'Ingresá nombre y un porcentaje de descuento mayor a 0.');
      return;
    }
    const id = promoForm.id || `promo_${Date.now()}`;
    const item: TravelCabPromotion = {
      ...promoForm,
      id,
      name: promoForm.name.trim(),
      modalTitle: promoForm.modalTitle.trim() || '¡Sorpresa! Descuento en tu viaje',
      modalMessage: promoForm.modalMessage.trim() || `¡Felicitaciones! Te regalamos ${promoForm.discountPct}% OFF.`,
      discountPct: Number(promoForm.discountPct),
      daysOfWeek: promoForm.daysOfWeek.length > 0 ? promoForm.daysOfWeek : ['Todos los días'],
      paymentMethods: promoForm.paymentMethods.length > 0 ? promoForm.paymentMethods : ['Efectivo'],
      categories: promoForm.categories.length > 0 ? promoForm.categories : ['all'],
      createdAt: promoForm.createdAt || Date.now(),
    };

    const exists = promotions.some((p) => p.id === id);
    const next = exists ? promotions.map((p) => (p.id === id ? item : p)) : [item, ...promotions];
    await persistPromotions(next);
    setPromoForm({
      id: '',
      name: '',
      modalTitle: '¡Sorpresa! Viajá con Descuento 🎉',
      modalMessage: '¡Felicitaciones! En este horario tenés un {pct}% de descuento pagando en efectivo.',
      discountPct: 8,
      enabled: true,
      paymentMethods: ['Efectivo'],
      specificDate: '',
      startDate: '',
      endDate: '',
      daysOfWeek: ['Todos los días'],
      startTime: '',
      endTime: '',
      targetGender: 'all',
      birthdayOnly: false,
      minAge: null,
      maxAge: null,
      categories: ['all'],
    });
  };

  const applyWomanDayPreset = () => {
    setPromoForm({
      id: '',
      name: 'Día de la Mujer (8M)',
      modalTitle: '💜 ¡Feliz Día de la Mujer!',
      modalMessage: 'Hoy 8 de marzo TravelCab te regala un 15% OFF especial en tu viaje.',
      discountPct: 15,
      enabled: true,
      paymentMethods: ['Efectivo', 'Mercado Pago'],
      specificDate: '2026-03-08',
      startDate: '',
      endDate: '',
      daysOfWeek: ['Todos los días'],
      startTime: '00:00',
      endTime: '23:59',
      targetGender: 'Femenino',
      birthdayOnly: false,
      minAge: null,
      maxAge: null,
      categories: ['all'],
    });
  };

  // --- PACKS PREPAGOS CRUD ---
  const persistPacks = async (next: PrepaidPack[]) => {
    setSavingPacks(true);
    try {
      await setDoc(
        doc(db, 'system_config', 'travelcab_prepaid_packs'),
        { packs: next, updatedAt: Date.now() },
        { merge: true }
      );
      notify('ok', 'Packs prepagos guardados correctamente.');
    } catch (err: any) {
      notify('err', err?.message || 'Error guardando packs.');
    } finally {
      setSavingPacks(false);
    }
  };

  const handleSavePackForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceArs = Math.round(Number(packForm.priceArs || 0));
    const bonusPct = Math.max(0, Number(packForm.bonusPct || 0));
    const creditArs = Math.round(priceArs * (1 + bonusPct / 100));
    if (!packForm.name.trim() || priceArs < 100) {
      notify('err', 'Ingresá nombre y un precio válido.');
      return;
    }
    const id = packForm.id || `pack_${Date.now()}`;
    const item: PrepaidPack = {
      ...packForm,
      id,
      priceArs,
      bonusPct,
      creditArs,
      badge: packForm.badge?.trim() || `+${bonusPct}% BONO`,
      order: packForm.order || packs.length + 1,
    };
    const exists = packs.some((p) => p.id === id);
    const next = exists ? packs.map((p) => (p.id === id ? item : p)) : [...packs, item];
    await persistPacks(next);
    setPackForm({
      id: '',
      name: '',
      description: '',
      priceArs: 20000,
      bonusPct: 10,
      creditArs: 22000,
      badge: '+10% REGALO',
      active: true,
      order: next.length + 1,
    });
  };

  // --- BILLETERAS USUARIOS ADMIN ---
  const fetchAdminUsers = async (queryStr = userSearch) => {
    setLoadingUsers(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/admin/wallet/users?q=${encodeURIComponent(queryStr)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Error cargando usuarios');
      setUsersList(Array.isArray(data.users) ? data.users : []);
    } catch (err: any) {
      notify('err', err?.message || 'No se pudieron consultar los usuarios.');
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadUserTransactions = async (uid: string) => {
    setLoadingTxs(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch(`/api/admin/wallet/users?userId=${encodeURIComponent(uid)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      setUserTxs(Array.isArray(data.transactions) ? data.transactions : []);
    } catch {
      setUserTxs([]);
    } finally {
      setLoadingTxs(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'wallets' && usersList.length === 0) {
      fetchAdminUsers('');
    }
  }, [activeTab]);

  const handleAdjustWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setSubmittingAdjust(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/admin/wallet/adjust', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          userId: selectedUser.id,
          action: adjustAction,
          amountArs: Number(adjustAmount || 0),
          bonusPct: adjustAction === 'credit_cash' ? Number(adjustBonusPct || 0) : 0,
          packName: adjustPackName,
          paymentChannel: adjustChannel,
          note: adjustNote,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Error aplicando operación.');

      const updatedUser = {
        ...selectedUser,
        walletBalance: data.walletBalance,
        pendingDebtArs: data.pendingDebtArs,
      };
      setSelectedUser(updatedUser);
      setUsersList((prev) => prev.map((u) => (u.id === selectedUser.id ? updatedUser : u)));
      setAdjustNote('');
      setAdjustPackName('');
      await loadUserTransactions(selectedUser.id);
      notify('ok', `Operación aplicada: ${data.concept}`);
    } catch (err: any) {
      notify('err', err?.message || 'Error aplicando movimiento.');
    } finally {
      setSubmittingAdjust(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#0A2A5B] flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#FF5A19]" />
            <span>Promociones Sorpresa, Packs y Billeteras TravelCab</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configurá descuentos sectorizados por fecha/horario/perfil, packs prepagos con bono y administrá saldos o devoluciones en oficina.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'promos' as ConsoleTab, label: 'Promociones Sorpresa', icon: <Gift className="w-4 h-4" /> },
            { id: 'packs' as ConsoleTab, label: 'Packs Prepagos', icon: <Coins className="w-4 h-4" /> },
            { id: 'wallets' as ConsoleTab, label: 'Billeteras de Usuarios', icon: <Wallet className="w-4 h-4" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#0A2A5B] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: PROMOCIONES SORPRESA SECTORIZADAS                              */}
      {/* ===================================================================== */}
      {activeTab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePromoForm}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 h-fit"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-black text-[#0A2A5B]">
                {promoForm.id ? 'Editar Promoción' : 'Nueva Promoción Sorpresa'}
              </h2>
              <button
                type="button"
                onClick={applyWomanDayPreset}
                className="text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-lg cursor-pointer"
              >
                Plantilla 8M
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre interno *</label>
                <input
                  type="text"
                  required
                  value={promoForm.name}
                  onChange={(e) => setPromoForm({ ...promoForm, name: e.target.value })}
                  placeholder="Ej: Descuento Efectivo Mediodía"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">% Descuento *</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  step="0.5"
                  required
                  value={promoForm.discountPct}
                  onChange={(e) => setPromoForm({ ...promoForm, discountPct: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-[#FF5A19]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Título del Modal Sorpresa</label>
              <input
                type="text"
                value={promoForm.modalTitle}
                onChange={(e) => setPromoForm({ ...promoForm, modalTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Mensaje al Pasajero <span className="text-slate-400 font-normal">(podés usar {'{pct}'})</span>
              </label>
              <textarea
                rows={2}
                value={promoForm.modalMessage}
                onChange={(e) => setPromoForm({ ...promoForm, modalMessage: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            {/* Medios de pago */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1.5">Medios de pago alcanzados</label>
              <div className="flex flex-wrap gap-2">
                {(['Efectivo', 'Mercado Pago'] as const).map((pm) => {
                  const checked = promoForm.paymentMethods.includes(pm);
                  return (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => {
                        const next = checked
                          ? promoForm.paymentMethods.filter((x) => x !== pm)
                          : [...promoForm.paymentMethods, pm];
                        setPromoForm({ ...promoForm, paymentMethods: next.length ? next : ['Efectivo'] });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        checked
                          ? 'bg-[#0A2A5B] text-white border-[#0A2A5B]'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {pm}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Billetera TravelCab no acumula descuento sorpresa porque ya incluye bonificación al cargar saldo.
              </p>
            </div>

            {/* Filtros de Fechas y Horarios */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3">
              <p className="text-[11px] font-black text-[#0A2A5B] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FF5A19]" />
                Vigencia por Fecha, Días y Horarios
              </p>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Fecha exacta</label>
                  <input
                    type="date"
                    value={promoForm.specificDate || ''}
                    onChange={(e) => setPromoForm({ ...promoForm, specificDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Desde</label>
                  <input
                    type="date"
                    value={promoForm.startDate || ''}
                    onChange={(e) => setPromoForm({ ...promoForm, startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Hasta</label>
                  <input
                    type="date"
                    value={promoForm.endDate || ''}
                    onChange={(e) => setPromoForm({ ...promoForm, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Días de la semana</label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OPTIONS.map((day) => {
                    const active = promoForm.daysOfWeek.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          if (day === 'Todos los días') {
                            setPromoForm({ ...promoForm, daysOfWeek: ['Todos los días'] });
                          } else {
                            const filtered = promoForm.daysOfWeek.filter((d) => d !== 'Todos los días');
                            const next = filtered.includes(day)
                              ? filtered.filter((d) => d !== day)
                              : [...filtered, day];
                            setPromoForm({
                              ...promoForm,
                              daysOfWeek: next.length ? next : ['Todos los días'],
                            });
                          }
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                          active
                            ? 'bg-[#FF5A19] text-white border-[#FF5A19]'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Hora inicio (ARG)</label>
                  <input
                    type="time"
                    value={promoForm.startTime || ''}
                    onChange={(e) => setPromoForm({ ...promoForm, startTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Hora fin (ARG)</label>
                  <input
                    type="time"
                    value={promoForm.endTime || ''}
                    onChange={(e) => setPromoForm({ ...promoForm, endTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Segmentación demográfica */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3">
              <p className="text-[11px] font-black text-[#0A2A5B] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#FF5A19]" />
                Segmentación de Usuarios (Opcional)
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Género</label>
                  <select
                    value={promoForm.targetGender}
                    onChange={(e) => setPromoForm({ ...promoForm, targetGender: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="all">Todos</option>
                    <option value="Femenino">Solo Mujeres</option>
                    <option value="Masculino">Solo Hombres</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Edad mín.</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Ej: 18"
                    value={promoForm.minAge ?? ''}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, minAge: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Edad máx.</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Ej: 65"
                    value={promoForm.maxAge ?? ''}
                    onChange={(e) =>
                      setPromoForm({ ...promoForm, maxAge: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(promoForm.birthdayOnly)}
                  onChange={(e) => setPromoForm({ ...promoForm, birthdayOnly: e.target.checked })}
                  className="accent-[#FF5A19]"
                />
                <span>Solo el día de su cumpleaños (según ficha de perfil)</span>
              </label>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Categorías alcanzadas</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPromoForm({ ...promoForm, categories: ['all'] })}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                      promoForm.categories.includes('all')
                        ? 'bg-[#0A2A5B] text-white border-[#0A2A5B]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    Todas
                  </button>
                  {categories.map((cat) => {
                    const active = promoForm.categories.includes(cat.name);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          const base = promoForm.categories.filter((c) => c !== 'all');
                          const next = active ? base.filter((c) => c !== cat.name) : [...base, cat.name];
                          setPromoForm({ ...promoForm, categories: next.length ? next : ['all'] });
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                          active
                            ? 'bg-[#0A2A5B] text-white border-[#0A2A5B]'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPromos}
              className="w-full py-3 rounded-xl bg-[#FF5A19] hover:bg-[#e04e14] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              {savingPromos ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{promoForm.id ? 'Actualizar Promoción' : 'Guardar y Activar Promoción'}</span>
            </button>
          </form>

          {/* Listado de Promociones */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-black text-[#0A2A5B]">
              Reglas Configuradas ({promotions.length})
            </h2>
            {promotions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                Todavía no creaste promociones sorpresa. Creá una desde el panel izquierdo (por ejemplo: <em>Descuento Efectivo Mediodía</em> o <em>Especial 8M Mujeres</em>).
              </div>
            ) : (
              promotions.map((p) => (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    p.enabled ? 'border-emerald-200' : 'border-slate-200 opacity-65'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FF5A19] text-white text-[11px] font-black">
                        -{p.discountPct}% OFF
                      </span>
                      <h3 className="text-sm font-black text-[#0A2A5B]">{p.name}</h3>
                      {p.targetGender !== 'all' && (
                        <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">
                          {p.targetGender}
                        </span>
                      )}
                      {p.birthdayOnly && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Cumpleaños
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{p.modalTitle}</p>
                    <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                      <span>Pagos: {(p.paymentMethods || ['Efectivo']).join(', ')}</span>
                      <span>· Días: {(p.daysOfWeek || ['Todos los días']).join(', ')}</span>
                      {p.specificDate ? <span>· Fecha: {p.specificDate}</span> : null}
                      {p.startTime && p.endTime ? (
                        <span className="inline-flex items-center gap-1">
                          · <Clock className="w-3 h-3" /> {p.startTime}-{p.endTime}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next = promotions.map((x) =>
                          x.id === p.id ? { ...x, enabled: !x.enabled } : x
                        );
                        persistPromotions(next);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        p.enabled
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}
                    >
                      {p.enabled ? 'Activa' : 'Pausada'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromoForm(p)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-[#0A2A5B] cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => persistPromotions(promotions.filter((x) => x.id !== p.id))}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: PACKS PREPAGOS CON BONIFICACIÓN                                */}
      {/* ===================================================================== */}
      {activeTab === 'packs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePackForm}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 h-fit"
          >
            <h2 className="text-sm font-black text-[#0A2A5B] border-b border-slate-100 pb-2">
              {packForm.id ? 'Editar Pack Prepago' : 'Nuevo Pack de Saldo Bonificado'}
            </h2>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre del Pack *</label>
              <input
                type="text"
                required
                value={packForm.name}
                onChange={(e) => setPackForm({ ...packForm, name: e.target.value })}
                placeholder="Ej: Pack Ejecutivo $100.000"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Paga ($ ARS) *</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={packForm.priceArs}
                  onChange={(e) => {
                    const price = Number(e.target.value || 0);
                    setPackForm({
                      ...packForm,
                      priceArs: price,
                      creditArs: Math.round(price * (1 + Number(packForm.bonusPct || 0) / 100)),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-[#0A2A5B]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Bonificación (%) *</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  required
                  value={packForm.bonusPct}
                  onChange={(e) => {
                    const bonus = Number(e.target.value || 0);
                    setPackForm({
                      ...packForm,
                      bonusPct: bonus,
                      creditArs: Math.round(Number(packForm.priceArs || 0) * (1 + bonus / 100)),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-emerald-700"
                />
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-800">Acredita en Billetera:</span>
              <span className="text-base font-black text-emerald-700">
                {formatArs(Math.round(Number(packForm.priceArs || 0) * (1 + Number(packForm.bonusPct || 0) / 100)))}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Descripción / Etiqueta</label>
              <input
                type="text"
                value={packForm.description}
                onChange={(e) => setPackForm({ ...packForm, description: e.target.value })}
                placeholder="Ej: Cargás $100.000 y viajás por $120.000 sin recargos digitales"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingPacks}
              className="w-full py-3 rounded-xl bg-[#0A2A5B] hover:bg-[#071f45] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              {savingPacks ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Guardar Pack Prepago</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-sm font-black text-[#0A2A5B]">
              Packs Activos para Pasajeros ({packs.length})
            </h2>
            {packs.map((pack) => (
              <div
                key={pack.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      +{pack.bonusPct}% BONO
                    </span>
                    <h3 className="text-sm font-black text-[#0A2A5B]">{pack.name}</h3>
                  </div>
                  <p className="text-xs text-slate-500">{pack.description}</p>
                  <p className="text-xs font-bold text-slate-700">
                    Paga {formatArs(pack.priceArs)} → Recibe{' '}
                    <span className="text-emerald-700 font-black">{formatArs(pack.creditArs)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = packs.map((x) =>
                        x.id === pack.id ? { ...x, active: !x.active } : x
                      );
                      persistPacks(next);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      pack.active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {pack.active ? 'Activo' : 'Oculto'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackForm(pack)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 text-[#0A2A5B] cursor-pointer"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => persistPacks(packs.filter((x) => x.id !== pack.id))}
                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: BILLETERAS DE USUARIOS (CARGAS EN EFECTIVO, DEVOLUCIONES...)   */}
      {/* ===================================================================== */}
      {activeTab === 'wallets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchAdminUsers(userSearch)}
                  placeholder="Buscar por nombre, email, teléfono o DNI..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => fetchAdminUsers(userSearch)}
                className="px-3.5 py-2 rounded-xl bg-[#0A2A5B] text-white text-xs font-bold cursor-pointer"
              >
                Buscar
              </button>
            </div>

            {loadingUsers ? (
              <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Cargando pasajeros...</span>
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {usersList.map((u) => {
                  const isSel = selectedUser?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedUser(u);
                        loadUserTransactions(u.id);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-sky-50 border-[#0A2A5B]'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-black text-[#0A2A5B] truncate">{u.customerName}</p>
                        <span className="text-xs font-black text-emerald-700 shrink-0">
                          {formatArs(u.walletBalance)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{u.email || u.phone || u.id}</p>
                      {u.pendingDebtArs > 0 && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
                          Deuda pendiente: {formatArs(u.pendingDebtArs)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-5">
            {!selectedUser ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
                Seleccioná un usuario de la lista para acreditarle un Pack Prepago abonado en efectivo/transferencia, registrar una devolución o saldar una deuda.
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-base font-black text-[#0A2A5B]">{selectedUser.customerName}</h2>
                      <p className="text-xs text-slate-500">
                        {selectedUser.email} {selectedUser.phone ? `· ${selectedUser.phone}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-3">
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-right">
                        <p className="text-[10px] font-bold text-emerald-700 uppercase">Saldo Disponible</p>
                        <p className="text-lg font-black text-emerald-800">{formatArs(selectedUser.walletBalance)}</p>
                      </div>
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-right">
                        <p className="text-[10px] font-bold text-rose-700 uppercase">Deuda Viajes</p>
                        <p className="text-lg font-black text-rose-800">{formatArs(selectedUser.pendingDebtArs)}</p>
                      </div>
                    </div>
                  </div>

                  {/* Atajos de Packs rápidos */}
                  {adjustAction === 'credit_cash' && (
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 mb-1.5">Atajo rápido de Pack Prepago:</p>
                      <div className="flex flex-wrap gap-2">
                        {packs.filter((p) => p.active !== false).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setAdjustAmount(String(p.priceArs));
                              setAdjustBonusPct(String(p.bonusPct));
                              setAdjustPackName(p.name);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 text-[11px] font-bold text-[#0A2A5B] cursor-pointer"
                          >
                            {p.name} ({formatArs(p.priceArs)} → {formatArs(p.creditArs)})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleAdjustWallet} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Operación</label>
                        <select
                          value={adjustAction}
                          onChange={(e) => setAdjustAction(e.target.value as any)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                        >
                          <option value="credit_cash">Cargar Saldo Prepago (+Bono)</option>
                          <option value="refund">Devolución / Reintegro (+)</option>
                          <option value="clear_debt">Saldar Deuda Pasajero</option>
                          <option value="debit">Débito / Corrección (-)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Canal de Cobro</label>
                        <select
                          value={adjustChannel}
                          onChange={(e) => setAdjustChannel(e.target.value as any)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                        >
                          <option value="Efectivo">Efectivo en Oficina</option>
                          <option value="Transferencia">Transferencia Bancaria</option>
                          <option value="Ajuste Interno">Ajuste Interno</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {adjustAction === 'credit_cash' ? 'Monto abonado ($ ARS)' : 'Importe ($ ARS)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          required={adjustAction !== 'clear_debt'}
                          value={adjustAmount}
                          onChange={(e) => setAdjustAmount(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-[#0A2A5B]"
                        />
                      </div>
                    </div>

                    {adjustAction === 'credit_cash' && (
                      <div className="grid grid-cols-2 gap-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 items-center">
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-800 mb-1">Bonificación (%)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={adjustBonusPct}
                            onChange={(e) => {
                              setAdjustBonusPct(e.target.value);
                              setAdjustPackName('');
                            }}
                            className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-black text-emerald-700"
                          />
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] font-bold text-emerald-700 uppercase">Se acreditará en Billetera</p>
                          <p className="text-base font-black text-emerald-800">
                            {formatArs(
                              Math.round(Number(adjustAmount || 0) * (1 + Number(adjustBonusPct || 0) / 100))
                            )}
                          </p>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Observación / Motivo</label>
                      <input
                        type="text"
                        value={adjustNote}
                        onChange={(e) => setAdjustNote(e.target.value)}
                        placeholder="Ej: Pago en recepción sucursal Tucumán / Devolución viaje cancelado..."
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingAdjust}
                      className="w-full py-3 rounded-xl bg-[#0A2A5B] hover:bg-[#071f45] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {submittingAdjust ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      <span>Ejecutar Movimiento en Billetera</span>
                    </button>
                  </form>
                </div>

                {/* Historial de billetera del usuario */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#0A2A5B]">Últimos Movimientos del Usuario</h3>
                    <button
                      type="button"
                      onClick={() => loadUserTransactions(selectedUser.id)}
                      className="text-xs font-bold text-slate-500 hover:text-[#0A2A5B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Actualizar</span>
                    </button>
                  </div>
                  {loadingTxs ? (
                    <p className="text-xs text-slate-400">Cargando movimientos...</p>
                  ) : userTxs.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin movimientos de billetera registrados todavía.</p>
                  ) : (
                    <div className="space-y-2">
                      {userTxs.map((tx) => {
                        const amt = Number(tx.amount || 0);
                        return (
                          <div
                            key={tx.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {amt >= 0 ? (
                                <ArrowUpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <ArrowDownCircle className="w-4 h-4 text-rose-600 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 truncate">{tx.concept || tx.type}</p>
                                <p className="text-[10px] text-slate-400">
                                  {tx.createdAt ? new Date(tx.createdAt).toLocaleString('es-AR') : ''}
                                  {tx.actorEmail ? ` · por ${tx.actorEmail}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className={`font-black shrink-0 ${amt >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {amt >= 0 ? `+${formatArs(amt)}` : formatArs(amt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
