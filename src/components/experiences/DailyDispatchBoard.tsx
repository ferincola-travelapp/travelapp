'use client';

import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Users,
  MapPin,
  Clock,
  Bus,
  UserCheck,
  DollarSign,
  CheckCircle2,
  MessageCircle,
  Printer,
  Eye,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';
import { doc, updateDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import {
  BUSINESS_UNIT_META,
  OPERATIONAL_STATUS_META,
  NormalizedReservation,
  buildDailyManifestWhatsApp,
  buildPublicReservationProjection,
  createTimelineEvent,
} from '@/lib/experience-reservations';

interface DailyDispatchBoardProps {
  reservations: NormalizedReservation[];
  onSelectReservation: (res: NormalizedReservation) => void;
}

function getIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

export function DailyDispatchBoard({
  reservations,
  onSelectReservation,
}: DailyDispatchBoardProps) {
  const [dateMode, setDateMode] = useState<'today' | 'tomorrow' | 'next7' | 'all' | 'custom'>('next7');
  const [customDate, setCustomDate] = useState<string>(() => getIsoDateOffset(0));
  const [unitFilter, setUnitFilter] = useState<'all' | 'experience_b2b' | 'lunaviajera'>('all');
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const todayStr = getIsoDateOffset(0);
  const tomorrowStr = getIsoDateOffset(1);
  const plus7Str = getIsoDateOffset(7);

  const filteredActive = useMemo(() => {
    return reservations.filter((r) => {
      if (r.estado === 'Cancelada' || r.operationalStatus === 'cancelada') return false;
      if (!r.isReceptiveExcursion) return false;
      if (unitFilter !== 'all' && r.businessUnit !== unitFilter) return false;

      const d = (r.departureDate || '').slice(0, 10);
      if (dateMode === 'today') return d === todayStr;
      if (dateMode === 'tomorrow') return d === tomorrowStr;
      if (dateMode === 'custom') return d === customDate;
      if (dateMode === 'next7') {
        if (!d) return true;
        return d >= todayStr && d <= plus7Str;
      }
      return true;
    });
  }, [reservations, unitFilter, dateMode, customDate, todayStr, tomorrowStr, plus7Str]);

  // Agrupar por Fecha + Excursión
  const departureGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        date: string;
        tourTitle: string;
        items: NormalizedReservation[];
      }
    >();

    filteredActive.forEach((r) => {
      const d = (r.departureDate || 'Sin fecha asignada').slice(0, 10);
      const key = `${d}__${r.tourTitle}`;
      if (!map.has(key)) {
        map.set(key, { key, date: d, tourTitle: r.tourTitle, items: [] });
      }
      map.get(key)!.items.push(r);
    });

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        items: [...g.items].sort((a, b) => {
          const orderDiff = (a.logistics.pickupOrder || 999) - (b.logistics.pickupOrder || 999);
          if (orderDiff !== 0) return orderDiff;
          return (a.logistics.confirmedPickupTime || '99:99').localeCompare(
            b.logistics.confirmedPickupTime || '99:99'
          );
        }),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredActive]);

  const handleQuickBoardAll = async (res: NormalizedReservation) => {
    setCheckingInId(res.id);
    try {
      const nowIso = new Date().toISOString();
      const actor = auth.currentUser?.email || 'Despacho Diario';
      const updatedPax = res.passengersList.map((p) => ({
        ...p,
        checkedIn: true,
        checkedInAt: p.checkedInAt || nowIso,
      }));
      const updatedVoucher = {
        ...res.voucher,
        checkinStatus: 'boarded' as const,
        boardedCount: updatedPax.length,
        lastCheckinAt: nowIso,
      };
      const nextOpStatus =
        res.operationalStatus === 'finalizada' ? 'finalizada' : ('en_curso' as const);
      const nextTimeline = [
        ...res.timeline,
        createTimelineEvent({
          type: 'checkin',
          title: `Embarque confirmado desde Hoja de Ruta (${updatedPax.length}/${updatedPax.length} pax)`,
          actor,
          publicVisible: true,
        }),
      ];

      await updateDoc(doc(db, 'experience_reservations', res.id), {
        passengersList: updatedPax,
        voucher: updatedVoucher,
        operationalStatus: nextOpStatus,
        timeline: nextTimeline,
        updatedAt: nowIso,
      });

      await setDoc(
        doc(db, 'experience_reservation_status', res.reservationCode),
        buildPublicReservationProjection({
          ...res,
          passengersList: updatedPax,
          voucher: updatedVoucher,
          operationalStatus: nextOpStatus,
          timeline: nextTimeline,
        }),
        { merge: true }
      ).catch(() => {});
    } catch (err) {
      console.error('Error en check-in rápido:', err);
    } finally {
      setCheckingInId(null);
    }
  };

  const totalPaxInView = filteredActive.reduce((s, r) => s + r.cantidadPersonas, 0);
  const totalBoardedInView = filteredActive.reduce((s, r) => s + r.voucher.boardedCount, 0);
  const totalCashOnBoardArs = filteredActive
    .filter((r) => r.financials.currency === 'ARS')
    .reduce((s, r) => s + r.financials.balanceDue, 0);

  return (
    <div className="space-y-6">
      {/* FILTROS Y BARRA DE FECHA */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today' as const, label: 'Hoy' },
            { id: 'tomorrow' as const, label: 'Mañana' },
            { id: 'next7' as const, label: 'Próximos 7 días' },
            { id: 'all' as const, label: 'Todas las salidas' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setDateMode(btn.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                dateMode === btn.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {btn.label}
            </button>
          ))}

          <input
            type="date"
            value={customDate}
            onChange={(e) => {
              setCustomDate(e.target.value);
              setDateMode('custom');
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
          >
            <option value="all">Experience + Luna Viajera</option>
            <option value="experience_b2b">Solo TravelApp Experience</option>
            <option value="lunaviajera">Solo Luna Viajera</option>
          </select>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="h-4 w-4" /> Imprimir Hoja de Ruta
          </button>
        </div>
      </div>

      {/* RESUMEN RÁPIDO DE LA JORNADA */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-slate-400 block">
              SALIDAS PROGRAMADAS
            </span>
            <span className="text-2xl font-black text-slate-900">{departureGroups.length}</span>
            <span className="text-xs text-slate-500 block">{filteredActive.length} reservas activas</span>
          </div>
          <ClipboardList className="h-8 w-8 text-sky-500 opacity-80" />
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-emerald-600 block">
              EMBARQUE / PASAJEROS
            </span>
            <span className="text-2xl font-black text-emerald-700">
              {totalBoardedInView} / {totalPaxInView} pax
            </span>
            <span className="text-xs text-slate-500 block">Pasajeros embarcados en planilla</span>
          </div>
          <Users className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase text-amber-600 block">
              SALDO A COBRAR A BORDO (ARS)
            </span>
            <span className="text-2xl font-black text-amber-700">
              ${totalCashOnBoardArs.toLocaleString('es-AR')}
            </span>
            <span className="text-xs text-slate-500 block">Suma de saldos pendientes de la jornada</span>
          </div>
          <DollarSign className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
      </div>

      {/* CARDS DE SALIDA AGRUPADAS POR FECHA + EXCURSIÓN */}
      {departureGroups.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400 space-y-2">
          <Calendar className="h-10 w-10 mx-auto opacity-40" />
          <p className="font-bold text-slate-600">No hay salidas de excursiones para este rango de fechas.</p>
          <p className="text-xs">Probá seleccionando &quot;Todas las salidas&quot; o cambiando la fecha.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {departureGroups.map((group) => {
            const totalPax = group.items.reduce((s, r) => s + r.cantidadPersonas, 0);
            const confirmedPax = group.items
              .filter((r) => r.estado === 'Confirmada' || r.estado === 'Señada')
              .reduce((s, r) => s + r.cantidadPersonas, 0);
            const ttlPax = totalPax - confirmedPax;
            const boardedPax = group.items.reduce((s, r) => s + r.voucher.boardedCount, 0);
            const cashToCollect = group.items
              .filter((r) => r.financials.currency === 'ARS')
              .reduce((s, r) => s + r.financials.balanceDue, 0);

            const guides = Array.from(
              new Set(group.items.map((r) => r.logistics.coordinatorName).filter(Boolean))
            );
            const vehicles = Array.from(
              new Set(group.items.map((r) => r.logistics.vehicleLabel).filter(Boolean))
            );
            const firstGuidePhone =
              group.items.find((r) => r.logistics.coordinatorPhone)?.logistics.coordinatorPhone ||
              group.items.find((r) => r.logistics.driverPhone)?.logistics.driverPhone ||
              '';

            const manifestText = buildDailyManifestWhatsApp(
              group.date,
              group.tourTitle,
              group.items
            );
            const cleanGuideDigits = firstGuidePhone.replace(/\D/g, '');
            const guideWaHref = cleanGuideDigits
              ? `https://wa.me/${
                  cleanGuideDigits.length === 10 ? `549${cleanGuideDigits}` : cleanGuideDigits
                }?text=${encodeURIComponent(manifestText)}`
              : `https://wa.me/?text=${encodeURIComponent(manifestText)}`;

            return (
              <div
                key={group.key}
                className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
              >
                {/* CABECERA DE SALIDA */}
                <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-sky-300">
                      <span className="inline-flex items-center gap-1 bg-white/10 px-2.5 py-0.5 rounded-full">
                        <Calendar className="h-3.5 w-3.5" /> {group.date}
                      </span>
                      <span className="bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full">
                        {confirmedPax} pax confirmados/señados
                      </span>
                      {ttlPax > 0 && (
                        <span className="bg-amber-500/25 text-amber-300 px-2.5 py-0.5 rounded-full">
                          {ttlPax} pax en Time-to-Pay
                        </span>
                      )}
                      <span className="bg-white/10 text-white px-2.5 py-0.5 rounded-full">
                        Embarque: {boardedPax}/{totalPax}
                      </span>
                    </div>
                    <h3 className="text-lg font-black mt-1">{group.tourTitle}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-indigo-300" />
                        Guía: {guides.join(', ') || 'Sin asignar'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Bus className="h-3.5 w-3.5 text-sky-300" />
                        Móvil: {vehicles.join(', ') || 'Sin asignar'}
                      </span>
                      {cashToCollect > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Cobrar a bordo: ${cashToCollect.toLocaleString('es-AR')} ARS
                        </span>
                      )}
                    </div>
                  </div>

                  <a
                    href={guideWaHref}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-sm transition print:hidden"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar Hoja de Ruta al Guía
                  </a>
                </div>

                {/* PLANILLA DE PARADAS / PICK-UP */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-3.5">Orden / Hora</th>
                        <th className="p-3.5">Punto de Pick-up</th>
                        <th className="p-3.5">Reserva &amp; Pasajeros</th>
                        <th className="p-3.5 text-center">Pax</th>
                        <th className="p-3.5 text-right">Saldo a Cobrar</th>
                        <th className="p-3.5 text-center">Estado Operativo</th>
                        <th className="p-3.5 text-center print:hidden">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.items.map((res, idx) => {
                        const opMeta = OPERATIONAL_STATUS_META[res.operationalStatus];
                        const unitMeta = BUSINESS_UNIT_META[res.businessUnit];
                        const allBoarded = res.voucher.boardedCount >= res.cantidadPersonas;
                        return (
                          <tr key={res.id} className="hover:bg-slate-50/80">
                            <td className="p-3.5 whitespace-nowrap">
                              <span className="font-black text-slate-900 inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-sky-600" />
                                {res.logistics.confirmedPickupTime || 'A conf.'}
                              </span>
                              <span className="block text-[10px] text-slate-400">
                                Parada #{res.logistics.pickupOrder || idx + 1}
                              </span>
                            </td>

                            <td className="p-3.5">
                              <span className="font-bold text-slate-900 flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                                {res.logistics.pickupOrigin}
                              </span>
                              {res.logistics.roomNumber && (
                                <span className="text-[10px] text-slate-500 block ml-4">
                                  Ref/Hab: {res.logistics.roomNumber}
                                </span>
                              )}
                            </td>

                            <td className="p-3.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-slate-900">
                                  {res.reservationCode}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${unitMeta.badgeClass}`}
                                >
                                  {unitMeta.shortLabel}
                                </span>
                              </div>
                              <p className="text-slate-700 font-semibold mt-0.5">
                                {res.passengersList.map((p) => p.fullName).join(', ')}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono">
                                {res.telefonoPasajero || 'Sin tel.'}
                                {res.logistics.operationalNotes
                                  ? ` · Nota: ${res.logistics.operationalNotes}`
                                  : ''}
                              </p>
                            </td>

                            <td className="p-3.5 text-center font-black text-slate-800">
                              {res.cantidadPersonas}
                              <span className="block text-[10px] font-bold text-emerald-700">
                                ({res.voucher.boardedCount} ok)
                              </span>
                            </td>

                            <td className="p-3.5 text-right whitespace-nowrap">
                              {res.financials.balanceDue > 0 ? (
                                <span className="font-black text-amber-700">
                                  ${res.financials.balanceDue.toLocaleString('es-AR')}{' '}
                                  {res.financials.currency}
                                </span>
                              ) : (
                                <span className="text-emerald-600 font-black text-[11px]">
                                  ✓ Saldado
                                </span>
                              )}
                            </td>

                            <td className="p-3.5 text-center">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black border ${opMeta.badgeClass}`}
                              >
                                {opMeta.shortLabel}
                              </span>
                            </td>

                            <td className="p-3.5 text-center print:hidden">
                              <div className="flex items-center justify-center gap-1.5">
                                {!allBoarded && (
                                  <button
                                    type="button"
                                    disabled={checkingInId === res.id}
                                    onClick={() => handleQuickBoardAll(res)}
                                    title="Marcar todos a bordo"
                                    className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>Embarcar</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onSelectReservation(res)}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Gestionar</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
