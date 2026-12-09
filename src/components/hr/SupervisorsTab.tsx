'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  Car,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  UserPlus,
} from 'lucide-react';
import { collection, onSnapshot, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

export function SupervisorsTab() {
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isDriver, setIsDriver] = useState(false);
  const [commission, setCommission] = useState('5');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubSup = onSnapshot(collection(db, 'supervisors'), (snap) => {
      setSupervisors(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    const unsubDrv = onSnapshot(collection(db, 'partners'), (snap) => {
      setDrivers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => {
      unsubSup();
      unsubDrv();
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim()) return;
    setSaving(true);
    try {
      const code = `SUP-${lastName.trim().toUpperCase().slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`;
      const supRef = await addDoc(collection(db, 'supervisors'), {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fullName: `${firstName.trim()} ${lastName.trim()}`,
        name: `${firstName.trim()} ${lastName.trim()}`,
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        isDriver,
        commissionRate: Number(commission || 0),
        referralCode: code,
        supervisorCode: code,
        role: 'supervisor',
        status: 'active',
        isApproved: true,
        source: 'hr_dashboard',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      // Si también es conductor, pre-registrar su ficha en partners vinculada
      if (isDriver) {
        await addDoc(collection(db, 'partners'), {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          address: { street: address.trim(), number: '', city: '', province: '', postalCode: '' },
          supervisorId: supRef.id,
          supervisorCode: code,
          isSupervisorDriver: true,
          status: 'Activo',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }

      // Sincronizar cuenta con users/{authUid} y supervisors/{authUid} si ya existe en Auth
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (token) {
        await fetch('/api/hr/supervisor-status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ supervisorId: supRef.id, action: 'approve' }),
        }).catch(() => {});
      }

      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setAddress('');
      setIsDriver(false);
      setCommission('5');
    } finally {
      setSaving(false);
    }
  };

  const handleSetSupervisorStatus = async (sup: any, action: 'approve' | 'reject') => {
    setUpdatingId(sup.id);
    setFeedbackMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/hr/supervisor-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ supervisorId: sup.id, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setFeedbackMsg({
          type: 'err',
          text: data?.error || 'No se pudo actualizar el estado del supervisor.',
        });
        return;
      }
      const supName = sup.fullName || `${sup.firstName || ''} ${sup.lastName || ''}`.trim() || sup.email;
      setFeedbackMsg({
        type: 'ok',
        text:
          action === 'approve'
            ? `Supervisor "${supName}" habilitado correctamente.`
            : `Supervisor "${supName}" marcado como no habilitado.`,
      });
    } catch {
      setFeedbackMsg({
        type: 'err',
        text: 'Error de conexión al actualizar el supervisor.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const sortedSupervisors = [...supervisors].sort(
    (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
  );
  const pendingSupervisors = sortedSupervisors.filter(
    (s) => s.status === 'Pendiente' || (s.isApproved === false && s.status !== 'Suspendido' && s.status !== 'Rechazado')
  );
  const otherSupervisors = sortedSupervisors.filter(
    (s) => !(s.status === 'Pendiente' || (s.isApproved === false && s.status !== 'Suspendido' && s.status !== 'Rechazado'))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0a2a5b]">Gestión de Supervisores</h2>
          <p className="text-xs text-slate-500">
            Alta, solicitudes de onboarding web y habilitación de supervisores para gestionar flota y comisiones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pendingSupervisors.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 px-3 py-1 rounded-full">
              <Clock className="w-3.5 h-3.5" />
              {pendingSupervisors.length} pendiente{pendingSupervisors.length === 1 ? '' : 's'}
            </span>
          )}
          <span className="text-xs font-bold text-[#0a2a5b] bg-[#0a2a5b]/5 px-3 py-1 rounded-full w-fit">
            {supervisors.length} supervisores
          </span>
        </div>
      </div>

      {feedbackMsg && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            feedbackMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedbackMsg.text}
        </div>
      )}

      {/* Solicitudes Pendientes desde Landing /descargas/supervisores */}
      {pendingSupervisors.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-amber-700" />
              <div>
                <h3 className="text-sm font-black text-[#0a2a5b]">
                  Solicitudes Pendientes de Habilitación (Onboarding Web)
                </h3>
                <p className="text-[11px] text-slate-600">
                  Postulantes registrados desde /descargas/supervisores aguardando aprobación de RRHH.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {pendingSupervisors.map((s) => {
              const isBusy = updatingId === s.id;
              const reqDate = s.createdAt
                ? new Date(s.createdAt).toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })
                : '';
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-amber-200 bg-white p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 mb-1">
                        Pendiente RRHH
                      </span>
                      <p className="text-sm font-black text-[#0a2a5b]">
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Código prov.: {s.referralCode || s.supervisorCode || s.id.slice(0, 8)}
                        {reqDate ? ` · ${reqDate}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'supervisors', s.id))}
                      title="Eliminar solicitud"
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-600 space-y-1">
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3 h-3 shrink-0" /> {s.email}
                    </p>
                    {s.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 shrink-0" /> {s.phone}
                      </p>
                    )}
                    {s.address && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 shrink-0" /> {s.address}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSetSupervisorStatus(s, 'approve')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBusy ? 'Guardando...' : 'Habilitar'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSetSupervisorStatus(s, 'reject')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      No habilitar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Formulario de Alta */}
      <form onSubmit={handleCreate} className="bg-white/80 border border-slate-200/90 rounded-xl p-5 space-y-4">
        <p className="text-xs font-bold text-[#0a2a5b]">Formulario de Alta de Supervisor</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Nombre"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Apellido"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Correo electrónico"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Teléfono"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Domicilio"
            required
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              placeholder="Comisión %"
              min="0"
              max="100"
              step="0.5"
              required
              className="w-28 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none"
            />
            <span className="text-xs font-semibold text-slate-500">% Comisión</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          {/* Switch ¿Es conductor? SI / NO */}
          <label className="inline-flex items-center gap-3 cursor-pointer select-none">
            <span className="text-xs font-bold text-[#0a2a5b]">¿Es conductor?</span>
            <button
              type="button"
              role="switch"
              aria-checked={isDriver}
              onClick={() => setIsDriver((v) => !v)}
              className={`relative inline-flex h-6 w-12 items-center rounded-full transition-colors cursor-pointer ${
                isDriver ? 'bg-[#0a2a5b]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isDriver ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-xs font-bold text-slate-700">{isDriver ? 'SÍ' : 'NO'}</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" /> {saving ? 'Guardando...' : 'Dar de Alta Supervisor'}
          </button>
        </div>
      </form>

      {/* Listado de Supervisores */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {otherSupervisors.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            {pendingSupervisors.length > 0
              ? 'No hay otros supervisores habilitados o suspendidos aún.'
              : 'Sin supervisores registrados.'}
          </div>
        ) : (
          otherSupervisors.map((s) => {
            const linkedCount = drivers.filter(
              (d) => d.supervisorId === s.id || (s.referralCode && d.supervisorCode === s.referralCode)
            ).length;
            const isDisabled = s.status === 'Suspendido' || s.status === 'Rechazado' || s.isApproved === false;
            const isBusy = updatingId === s.id;
            return (
              <div key={s.id} className="rounded-xl border border-slate-200/90 bg-white/80 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0a2a5b] shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[#0a2a5b]">
                        {s.fullName || `${s.firstName || ''} ${s.lastName || ''}`}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Código: {s.referralCode || s.supervisorCode || s.id.slice(0, 8)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isDisabled
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isDisabled ? 'No habilitado' : 'Habilitado'}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'supervisors', s.id))}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-600 space-y-1">
                  <p className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> {s.email}</p>
                  {s.phone && <p className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> {s.phone}</p>}
                  {s.address && <p className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /> {s.address}</p>}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] gap-2">
                  <span className="font-bold text-[#0a2a5b]">Comisión: {s.commissionRate || 0}%</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                    <Car className="w-3.5 h-3.5 text-[#0a2a5b]" />
                    {linkedCount} cond. {s.isDriver ? '· También conduce' : ''}
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSetSupervisorStatus(s, isDisabled ? 'approve' : 'reject')}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer disabled:opacity-60 ${
                      isDisabled
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {isBusy ? '...' : isDisabled ? 'Habilitar' : 'Deshabilitar'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
