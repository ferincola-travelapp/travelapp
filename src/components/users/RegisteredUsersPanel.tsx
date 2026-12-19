'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  RefreshCw,
  Download,
  Mail,
  Phone,
  Shield,
  Car,
  Wallet,
  Star,
  Calendar,
  Clock,
  Eye,
  X,
  AlertCircle,
  Loader2,
  UserCheck,
  Database,
  KeyRound,
  ExternalLink,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';

export interface RegisteredUserRecord {
  uid: string;
  name: string;
  email: string;
  phone: string;
  dni: string;
  role: string;
  isAdmin: boolean;
  walletBalance: number;
  pendingDebtArs: number;
  rewardsPoints: number;
  photoURL: string;
  businessUnit: string;
  createdAtMs: number;
  lastLoginAtMs: number;
  providers: string[];
  disabled: boolean;
  hasFirestoreProfile: boolean;
  hasAuthAccount: boolean;
}

type RoleFilter = 'all' | 'passengers' | 'drivers' | 'staff';

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val?.toMillis === 'function') {
    const ms = val.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof val === 'object' && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  const str = String(val).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) ? n : 0;
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatDateAr(ms: number): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function formatArs(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

function normalizePhoneForWa(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

function classifyRole(u: RegisteredUserRecord): 'staff' | 'driver' | 'passenger' {
  const r = (u.role || '').toLowerCase();
  if (
    u.isAdmin ||
    ['admin', 'super_admin', 'superadmin', 'admin_global', 'supervisor', 'operator', 'operador'].includes(r)
  ) {
    return 'staff';
  }
  if (r === 'driver' || r === 'conductor') {
    return 'driver';
  }
  return 'passenger';
}

function getRoleBadge(u: RegisteredUserRecord): { label: string; className: string } {
  const r = (u.role || '').toLowerCase();
  if (r === 'super_admin' || r === 'superadmin' || r === 'admin_global') {
    return { label: 'Super Admin', className: 'bg-purple-50 text-purple-700 border-purple-200' };
  }
  if (u.isAdmin || r === 'admin') {
    return { label: 'Admin', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (r === 'supervisor') {
    return { label: 'Supervisor', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
  }
  if (r === 'operator' || r === 'operador') {
    return { label: 'Operador', className: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  if (r === 'driver' || r === 'conductor') {
    return { label: 'Conductor', className: 'bg-sky-50 text-sky-700 border-sky-200' };
  }
  return { label: 'Pasajero / App', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function mapFirestoreUser(uid: string, u: Record<string, any>): RegisteredUserRecord {
  const role = String(u.role || u.rol || (u.isAdmin ? 'admin' : 'passenger')).trim() || 'passenger';
  const isAdmin = Boolean(
    u.isAdmin === true ||
      u.is_owner === true ||
      ['admin', 'super_admin', 'superadmin', 'admin_global'].includes(role.toLowerCase())
  );
  return {
    uid,
    name: String(
      u.customerName || u.displayName || u.name || u.nombre_completo || 'Sin nombre'
    ).trim(),
    email: String(u.email || '').trim(),
    phone: String(u.phoneNumber || u.phone || u.whatsapp || '').trim(),
    dni: String(u.document?.number || u.documentNumber || u.dni || '').trim(),
    role,
    isAdmin,
    walletBalance: Number(u.walletBalance || 0),
    pendingDebtArs: Number(u.pendingDebtArs || 0),
    rewardsPoints: Number(u.rewardsPoints || u.loyaltyPoints || u.puntos_rewards || 0),
    photoURL: String(u.photoURL || u.photoUrl || '').trim(),
    businessUnit: String(u.businessUnit || 'TravelApp').trim() || 'TravelApp',
    createdAtMs: toMs(u.createdAt || u.created_at || u.updatedAt),
    lastLoginAtMs: toMs(u.lastLoginAt || u.pushUpdatedAt || u.updatedAt),
    providers: Array.isArray(u.providers) ? u.providers.map(String) : [],
    disabled: Boolean(u.disabled === true),
    hasFirestoreProfile: true,
    hasAuthAccount: false,
  };
}

export function RegisteredUsersPanel({ title = 'Usuarios Registrados (App / Web)' }: { title?: string }) {
  const { user: authCtxUser } = useAuth();
  const [apiUsers, setApiUsers] = useState<RegisteredUserRecord[]>([]);
  const [liveUsers, setLiveUsers] = useState<RegisteredUserRecord[]>([]);
  const [authMerged, setAuthMerged] = useState<boolean>(false);
  const [loadingApi, setLoadingApi] = useState<boolean>(false);
  const [loadingLive, setLoadingLive] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [selectedUser, setSelectedUser] = useState<RegisteredUserRecord | null>(null);

  const fetchFromApi = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setLoadingApi(true);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Error consultando /api/admin/users (${res.status})`);
      }
      if (Array.isArray(data.users)) {
        setApiUsers(data.users);
      }
      setAuthMerged(Boolean(data?.meta?.authMerged));
      setErrorMsg(null);
    } catch (err: any) {
      console.warn('[RegisteredUsersPanel] API error:', err);
      setErrorMsg(
        err?.message || 'No se pudo consultar la lista completa de Firebase Auth; mostrando Firestore en vivo.'
      );
    } finally {
      setLoadingApi(false);
    }
  }, []);

  // Fetch API merged (Firestore + Auth) once user session is ready
  useEffect(() => {
    if (authCtxUser?.uid) {
      fetchFromApi();
    }
  }, [authCtxUser?.uid, fetchFromApi]);

  // Real-time Firestore listener so new registrations appear immediately
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setLiveUsers(snap.docs.map((d) => mapFirestoreUser(d.id, d.data() || {})));
        setLoadingLive(false);
      },
      (err) => {
        console.error('[RegisteredUsersPanel] Firestore users listener error:', err);
        setLoadingLive(false);
        setErrorMsg((prev) =>
          prev || `Error leyendo colección users en Firestore: ${err?.message || 'sin permiso'}`
        );
      }
    );
    return () => unsub();
  }, []);

  const mergedUsers = useMemo(() => {
    const map = new Map<string, RegisteredUserRecord>();
    for (const au of apiUsers) {
      map.set(au.uid, au);
    }
    for (const lu of liveUsers) {
      const existing = map.get(lu.uid);
      if (existing) {
        map.set(lu.uid, {
          ...lu,
          name: lu.name && lu.name !== 'Sin nombre' ? lu.name : existing.name,
          email: lu.email || existing.email,
          phone: lu.phone || existing.phone,
          photoURL: lu.photoURL || existing.photoURL,
          createdAtMs: existing.createdAtMs || lu.createdAtMs,
          lastLoginAtMs: Math.max(existing.lastLoginAtMs, lu.lastLoginAtMs),
          providers: existing.providers.length > 0 ? existing.providers : lu.providers,
          disabled: Boolean(existing.disabled || lu.disabled),
          hasFirestoreProfile: true,
          hasAuthAccount: existing.hasAuthAccount,
        });
      } else {
        map.set(lu.uid, lu);
      }
    }
    return Array.from(map.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [apiUsers, liveUsers]);

  const stats = useMemo(() => {
    let passengers = 0;
    let driversOrStaff = 0;
    let withBalanceOrPoints = 0;
    for (const u of mergedUsers) {
      const cat = classifyRole(u);
      if (cat === 'passenger') passengers++;
      else driversOrStaff++;
      if (u.walletBalance > 0 || u.rewardsPoints > 0) withBalanceOrPoints++;
    }
    return {
      total: mergedUsers.length,
      passengers,
      driversOrStaff,
      withBalanceOrPoints,
    };
  }, [mergedUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedUsers.filter((u) => {
      const cat = classifyRole(u);
      if (roleFilter === 'passengers' && cat !== 'passenger') return false;
      if (roleFilter === 'drivers' && cat !== 'driver') return false;
      if (roleFilter === 'staff' && cat !== 'staff') return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.dni.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [mergedUsers, search, roleFilter]);

  const handleExportCsv = () => {
    const headers = [
      'UID',
      'Nombre',
      'Email',
      'Teléfono',
      'DNI',
      'Rol',
      'Saldo ARS',
      'Deuda ARS',
      'Puntos Rewards',
      'Origen Auth',
      'Perfil Firestore',
      'Alta',
      'Último Acceso',
    ];
    const rows = filteredUsers.map((u) => [
      escapeCsvCell(u.uid),
      escapeCsvCell(u.name),
      escapeCsvCell(u.email),
      escapeCsvCell(u.phone),
      escapeCsvCell(u.dni),
      escapeCsvCell(u.role),
      escapeCsvCell(u.walletBalance),
      escapeCsvCell(u.pendingDebtArs),
      escapeCsvCell(u.rewardsPoints),
      escapeCsvCell(u.hasAuthAccount ? 'Sí' : 'No'),
      escapeCsvCell(u.hasFirestoreProfile ? 'Sí' : 'No'),
      escapeCsvCell(formatDateAr(u.createdAtMs)),
      escapeCsvCell(formatDateAr(u.lastLoginAtMs)),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `usuarios_registrados_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isLoading = loadingLive && apiUsers.length === 0;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0a2a5b] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0a2a5b]" />
            <span>{title}</span>
            <span className="inline-flex items-center rounded-full bg-[#0a2a5b]/10 text-[#0a2a5b] px-2.5 py-0.5 text-xs font-bold">
              {mergedUsers.length}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {authMerged
              ? 'Sincronizado en tiempo real con Firestore y Firebase Auth (excluye sesiones anónimas).'
              : 'Mostrando perfiles registrados en tiempo real desde Firestore.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchFromApi}
            disabled={loadingApi}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:border-[#0a2a5b]/40 px-3 py-2 text-xs font-bold text-[#0a2a5b] transition cursor-pointer disabled:opacity-60"
          >
            {loadingApi ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredUsers.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a2a5b] hover:bg-[#071f45] px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Registrados</span>
            <Users className="w-4 h-4 text-[#0a2a5b]" />
          </div>
          <p className="text-2xl font-bold text-[#0a2a5b] mt-1.5">{stats.total}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {authMerged ? 'Auth + Firestore' : 'Firestore users'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Pasajeros / App</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-1.5">{stats.passengers}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Cuentas de clientes</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Conductores / Staff</span>
            <Shield className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-sky-700 mt-1.5">{stats.driversOrStaff}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Operación y flota</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Con Saldo o Puntos</span>
            <Star className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-1.5">{stats.withBalanceOrPoints}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Billetera o Rewards</p>
        </div>
      </div>

      {/* Buscador y Filtros */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre, email, teléfono, DNI o UID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-xs font-semibold text-slate-700 outline-none focus:border-[#0a2a5b]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'passengers', label: 'Pasajeros' },
              { id: 'drivers', label: 'Conductores' },
              { id: 'staff', label: 'Staff / Admin' },
            ] as { id: RoleFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRoleFilter(f.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                roleFilter === f.id
                  ? 'bg-[#0a2a5b] border-[#0a2a5b] text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-[#0a2a5b]/40'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 text-left">Usuario</th>
                <th className="px-4 py-3 text-left">Contacto</th>
                <th className="px-4 py-3 text-left">Rol / Origen</th>
                <th className="px-4 py-3 text-left">Billetera &amp; Rewards</th>
                <th className="px-4 py-3 text-left">Alta / Último Acceso</th>
                <th className="px-4 py-3 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-[#0a2a5b]" />
                    Cargando usuarios registrados...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron usuarios con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const badge = getRoleBadge(u);
                  const initials = (u.name || u.email || 'U')
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  const waDigits = normalizePhoneForWa(u.phone);

                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          {u.photoURL && /^https?:\/\//i.test(u.photoURL) ? (
                            <img
                              src={u.photoURL}
                              alt={u.name}
                              className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded-full bg-[#0a2a5b]/10 text-[#0a2a5b] flex items-center justify-center text-[11px] font-bold shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{u.name}</p>
                            <p className="text-[10px] font-mono text-slate-400 truncate max-w-[160px]" title={u.uid}>
                              {u.uid}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="space-y-0.5 text-[11px]">
                          <p className="flex items-center gap-1.5 text-slate-700 font-medium">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{u.email || 'Sin email'}</span>
                          </p>
                          {u.phone ? (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline font-semibold"
                            >
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{u.phone}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <p className="flex items-center gap-1.5 text-slate-400">
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>Sin teléfono</span>
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                            {badge.label}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {u.hasAuthAccount && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                                <KeyRound className="w-2.5 h-2.5" />
                                {u.hasFirestoreProfile ? 'Auth + Firestore' : 'Solo Auth'}
                              </span>
                            )}
                            {!u.hasAuthAccount && u.hasFirestoreProfile && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
                                <Database className="w-2.5 h-2.5" /> Firestore
                              </span>
                            )}
                            {u.disabled && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                                Deshabilitado
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="space-y-0.5 text-[11px]">
                          <p className="inline-flex items-center gap-1 font-bold text-[#0a2a5b]">
                            <Wallet className="w-3 h-3 text-emerald-600" />
                            <span>{formatArs(u.walletBalance)}</span>
                          </p>
                          {u.pendingDebtArs > 0 && (
                            <p className="text-[10px] font-bold text-rose-600">
                              Deuda: {formatArs(u.pendingDebtArs)}
                            </p>
                          )}
                          <p className="flex items-center gap-1 text-amber-600 font-semibold">
                            <Star className="w-3 h-3" />
                            <span>{u.rewardsPoints.toLocaleString('es-AR')} pts</span>
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        <p className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{formatDateAr(u.createdAtMs)}</span>
                        </p>
                        <p className="flex items-center gap-1 text-slate-400 mt-0.5">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatDateAr(u.lastLoginAtMs)}</span>
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0a2a5b] hover:border-[#0a2a5b]/50 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver ficha</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Ficha Completa */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                {selectedUser.photoURL && /^https?:\/\//i.test(selectedUser.photoURL) ? (
                  <img
                    src={selectedUser.photoURL}
                    alt={selectedUser.name}
                    className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-[#0a2a5b]/10 text-[#0a2a5b] flex items-center justify-center font-bold shrink-0">
                    {(selectedUser.name || 'U').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0a2a5b] truncate">{selectedUser.name}</h3>
                  <p className="text-[11px] font-mono text-slate-400 truncate">{selectedUser.uid}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Email</p>
                  <p className="font-semibold text-slate-800 mt-0.5 break-all">
                    {selectedUser.email || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Teléfono</p>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedUser.phone || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">DNI</p>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedUser.dni || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Rol / Unidad</p>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedUser.role} · {selectedUser.businessUnit}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Saldo</p>
                  <p className="text-sm font-black text-emerald-800 mt-0.5">
                    {formatArs(selectedUser.walletBalance)}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-center">
                  <p className="text-[10px] font-bold text-rose-700 uppercase">Deuda</p>
                  <p className="text-sm font-black text-rose-800 mt-0.5">
                    {formatArs(selectedUser.pendingDebtArs)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center">
                  <p className="text-[10px] font-bold text-amber-700 uppercase">Rewards</p>
                  <p className="text-sm font-black text-amber-800 mt-0.5">
                    {selectedUser.rewardsPoints.toLocaleString('es-AR')}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-[11px] text-slate-600">
                <p>
                  <strong className="text-slate-800">Fecha de alta:</strong>{' '}
                  {formatDateAr(selectedUser.createdAtMs)}
                </p>
                <p>
                  <strong className="text-slate-800">Último acceso:</strong>{' '}
                  {formatDateAr(selectedUser.lastLoginAtMs)}
                </p>
                <p>
                  <strong className="text-slate-800">Fuentes:</strong>{' '}
                  {selectedUser.hasAuthAccount ? 'Firebase Auth' : 'Sin Auth'} ·{' '}
                  {selectedUser.hasFirestoreProfile ? 'Firestore users' : 'Sin doc Firestore'}
                </p>
                {selectedUser.providers.length > 0 && (
                  <p>
                    <strong className="text-slate-800">Proveedores:</strong>{' '}
                    {selectedUser.providers.join(', ')}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                {selectedUser.phone && (
                  <a
                    href={`https://wa.me/${normalizePhoneForWa(selectedUser.phone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Phone className="w-3.5 h-3.5" /> Contactar WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
