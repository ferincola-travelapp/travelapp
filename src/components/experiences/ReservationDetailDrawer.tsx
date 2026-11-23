'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  MapPin,
  Calendar,
  Users,
  Bus,
  UserCheck,
  DollarSign,
  CreditCard,
  MessageCircle,
  Send,
  FileText,
  Printer,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  History,
  Plus,
  Save,
  ShieldCheck,
  Building2,
  Sparkles,
  RefreshCw,
  Ban,
  CalendarClock,
  Loader2,
  Phone,
  ClipboardCheck,
} from 'lucide-react';
import { doc, updateDoc, setDoc, addDoc, collection } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import {
  BUSINESS_UNIT_META,
  CHANNEL_LABELS,
  OPERATIONAL_STATUS_META,
  NormalizedPassenger,
  NormalizedReservation,
  OperationalStatus,
  buildPublicReservationProjection,
  buildWhatsAppTemplates,
  createTimelineEvent,
  generateTrackingToken,
} from '@/lib/experience-reservations';

export interface CoordinatorOption {
  id: string;
  name: string;
  phone: string;
  email?: string;
  status?: string;
}

export interface ProviderOption {
  id: string;
  name: string;
  subCategory?: string;
  phone?: string;
  type?: string;
}

interface ReservationDetailDrawerProps {
  reservation: NormalizedReservation;
  coordinators: CoordinatorOption[];
  providers: ProviderOption[];
  onClose: () => void;
  onOpenMercadoPago: (res: NormalizedReservation) => void;
  onOpenManualPayment: (res: NormalizedReservation) => void;
  onOpenExtendTTL: (res: NormalizedReservation) => void;
}

type DrawerTab = 'resumen' | 'logistica' | 'pasajeros' | 'finanzas' | 'bitacora';

const OPERATIONAL_FLOW: OperationalStatus[] = [
  'pendiente_pago',
  'confirmada_sin_logistica',
  'logistica_asignada',
  'voucher_enviado',
  'en_curso',
  'finalizada',
];

export function ReservationDetailDrawer({
  reservation,
  coordinators,
  providers,
  onClose,
  onOpenMercadoPago,
  onOpenManualPayment,
  onOpenExtendTTL,
}: ReservationDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('resumen');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedTracking, setCopiedTracking] = useState(false);

  // Estado editable de Logística & Despacho
  const [departureDate, setDepartureDate] = useState(reservation.departureDate || '');
  const [departureTime, setDepartureTime] = useState(reservation.departureTime || '');
  const [pickupOrigin, setPickupOrigin] = useState(reservation.logistics.pickupOrigin || '');
  const [roomNumber, setRoomNumber] = useState(reservation.logistics.roomNumber || '');
  const [confirmedPickupTime, setConfirmedPickupTime] = useState(
    reservation.logistics.confirmedPickupTime || ''
  );
  const [pickupZone, setPickupZone] = useState(reservation.logistics.pickupZone || '');
  const [pickupOrder, setPickupOrder] = useState<number>(reservation.logistics.pickupOrder || 0);
  const [pickupConfirmed, setPickupConfirmed] = useState<boolean>(
    Boolean(reservation.logistics.pickupConfirmed)
  );
  const [coordinatorId, setCoordinatorId] = useState(reservation.logistics.coordinatorId || '');
  const [coordinatorName, setCoordinatorName] = useState(reservation.logistics.coordinatorName || '');
  const [coordinatorPhone, setCoordinatorPhone] = useState(
    reservation.logistics.coordinatorPhone || ''
  );
  const [providerName, setProviderName] = useState(reservation.logistics.providerName || '');
  const [supplierLocator, setSupplierLocator] = useState(reservation.logistics.supplierLocator || '');
  const [netCostSupplier, setNetCostSupplier] = useState<number>(
    reservation.logistics.netCostSupplier || 0
  );
  const [supplierPaid, setSupplierPaid] = useState<boolean>(
    Boolean(reservation.logistics.supplierPaid)
  );
  const [vehicleLabel, setVehicleLabel] = useState(reservation.logistics.vehicleLabel || '');
  const [driverName, setDriverName] = useState(reservation.logistics.driverName || '');
  const [driverPhone, setDriverPhone] = useState(reservation.logistics.driverPhone || '');
  const [operationalNotes, setOperationalNotes] = useState(
    reservation.logistics.operationalNotes || ''
  );

  // Pasajeros editables + check-in
  const [passengers, setPassengers] = useState<NormalizedPassenger[]>(reservation.passengersList);

  // Acciones especiales: reprogramar, cancelar, nota interna
  const [showRescheduleBox, setShowRescheduleBox] = useState(false);
  const [newRescheduleDate, setNewRescheduleDate] = useState(reservation.departureDate || '');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [internalNoteText, setInternalNoteText] = useState('');

  // WhatsApp dispatch state
  const [sendingWaKey, setSendingWaKey] = useState<string | null>(null);
  const [hotelContactPhone, setHotelContactPhone] = useState('');

  // Re-sincronizar cuando cambia el documento en vivo desde Firestore
  useEffect(() => {
    setDepartureDate(reservation.departureDate || '');
    setDepartureTime(reservation.departureTime || '');
    setPickupOrigin(reservation.logistics.pickupOrigin || '');
    setRoomNumber(reservation.logistics.roomNumber || '');
    setConfirmedPickupTime(reservation.logistics.confirmedPickupTime || '');
    setPickupZone(reservation.logistics.pickupZone || '');
    setPickupOrder(reservation.logistics.pickupOrder || 0);
    setPickupConfirmed(Boolean(reservation.logistics.pickupConfirmed));
    setCoordinatorId(reservation.logistics.coordinatorId || '');
    setCoordinatorName(reservation.logistics.coordinatorName || '');
    setCoordinatorPhone(reservation.logistics.coordinatorPhone || '');
    setProviderName(reservation.logistics.providerName || '');
    setSupplierLocator(reservation.logistics.supplierLocator || '');
    setNetCostSupplier(reservation.logistics.netCostSupplier || 0);
    setSupplierPaid(Boolean(reservation.logistics.supplierPaid));
    setVehicleLabel(reservation.logistics.vehicleLabel || '');
    setDriverName(reservation.logistics.driverName || '');
    setDriverPhone(reservation.logistics.driverPhone || '');
    setOperationalNotes(reservation.logistics.operationalNotes || '');
    setPassengers(reservation.passengersList);
  }, [reservation]);

  const actorName = auth.currentUser?.email || auth.currentUser?.displayName || 'Operador Concorde 360';
  const appOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://experience.travelapp.ar';

  const templates = useMemo(
    () => buildWhatsAppTemplates(reservation, appOrigin),
    [reservation, appOrigin]
  );

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  // Helper central: actualiza experience_reservations y sincroniza experience_reservation_status + contracted_trips
  const persistReservationUpdate = async (
    updates: Record<string, any>,
    timelineEvent: ReturnType<typeof createTimelineEvent>,
    nextNormalizedOverrides: Partial<NormalizedReservation> = {}
  ) => {
    const nowIso = new Date().toISOString();
    const ensuredToken = reservation.trackingToken || generateTrackingToken();
    const nextTimeline = [...reservation.timeline, timelineEvent];

    const finalPayload: Record<string, any> = {
      ...updates,
      trackingToken: ensuredToken,
      timeline: nextTimeline,
      updatedAt: nowIso,
    };

    await updateDoc(doc(db, 'experience_reservations', reservation.id), finalPayload);

    const mergedForProjection: NormalizedReservation = {
      ...reservation,
      ...nextNormalizedOverrides,
      trackingToken: ensuredToken,
      timeline: nextTimeline,
      updatedAt: nowIso,
    };

    await setDoc(
      doc(db, 'experience_reservation_status', reservation.reservationCode),
      buildPublicReservationProjection(mergedForProjection),
      { merge: true }
    ).catch(() => {});
  };

  // 1. Cambiar estado operativo
  const handleChangeOperationalStatus = async (nextStatus: OperationalStatus) => {
    if (saving || nextStatus === reservation.operationalStatus) return;
    setSaving(true);
    try {
      const nextMeta = OPERATIONAL_STATUS_META[nextStatus];
      const extraUpdates: Record<string, any> = { operationalStatus: nextStatus };
      if (nextStatus === 'cancelada') {
        extraUpdates.estado = 'Cancelada';
        extraUpdates.status = 'Cancelada';
      }
      if (nextStatus === 'no_show') {
        extraUpdates['voucher.checkinStatus'] = 'no_show';
      }
      await persistReservationUpdate(
        extraUpdates,
        createTimelineEvent({
          type: 'status_changed',
          title: `Estado operativo actualizado a "${nextMeta.shortLabel}"`,
          detail: nextMeta.description,
          actor: actorName,
          publicVisible: nextStatus !== 'no_show',
        }),
        {
          operationalStatus: nextStatus,
          estado: nextStatus === 'cancelada' ? 'Cancelada' : reservation.estado,
        }
      );
      showToast('success', `Estado actualizado: ${nextMeta.label}`);
    } catch (err: any) {
      showToast('error', `Error actualizando estado: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 2. Guardar Logística & Despacho
  const handleSaveLogistics = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updatedLogistics = {
        ...reservation.logistics,
        pickupOrigin: pickupOrigin.trim() || 'A confirmar',
        roomNumber: roomNumber.trim(),
        confirmedPickupTime: confirmedPickupTime.trim(),
        pickupZone: pickupZone.trim(),
        pickupOrder: Number(pickupOrder) || 0,
        pickupConfirmed,
        providerName: providerName.trim(),
        supplierLocator: supplierLocator.trim(),
        netCostSupplier: Number(netCostSupplier) || 0,
        supplierPaid,
        coordinatorId,
        coordinatorName: coordinatorName.trim(),
        coordinatorPhone: coordinatorPhone.trim(),
        vehicleLabel: vehicleLabel.trim(),
        driverName: driverName.trim(),
        driverPhone: driverPhone.trim(),
        operationalNotes: operationalNotes.trim(),
      };

      const hasAssignment =
        Boolean(updatedLogistics.confirmedPickupTime) ||
        Boolean(updatedLogistics.coordinatorName) ||
        Boolean(updatedLogistics.vehicleLabel) ||
        updatedLogistics.pickupConfirmed;

      const nextOpStatus: OperationalStatus =
        hasAssignment &&
        (reservation.operationalStatus === 'confirmada_sin_logistica' ||
          reservation.operationalStatus === 'reprogramada')
          ? 'logistica_asignada'
          : reservation.operationalStatus;

      const summaryParts = [
        updatedLogistics.confirmedPickupTime ? `Pick-up ${updatedLogistics.confirmedPickupTime}` : null,
        updatedLogistics.coordinatorName ? `Guía: ${updatedLogistics.coordinatorName}` : null,
        updatedLogistics.vehicleLabel ? `Móvil: ${updatedLogistics.vehicleLabel}` : null,
        updatedLogistics.supplierLocator ? `Loc: ${updatedLogistics.supplierLocator}` : null,
      ].filter(Boolean);

      await persistReservationUpdate(
        {
          departureDate,
          bookingDate: departureDate,
          departureTime,
          pickupOrigin: updatedLogistics.pickupOrigin,
          passengerHotel: updatedLogistics.pickupOrigin,
          logistics: updatedLogistics,
          operationalStatus: nextOpStatus,
        },
        createTimelineEvent({
          type: updatedLogistics.pickupConfirmed ? 'pickup_confirmed' : 'logistics_assigned',
          title: updatedLogistics.pickupConfirmed
            ? 'Pick-up y logística operativa confirmados'
            : 'Logística operativa actualizada',
          detail: summaryParts.join(' · ') || updatedLogistics.pickupOrigin,
          actor: actorName,
          publicVisible: true,
        }),
        {
          departureDate,
          departureTime,
          logistics: updatedLogistics,
          operationalStatus: nextOpStatus,
        }
      );

      // Sincronizar en contracted_trips si existe
      await updateDoc(doc(db, 'contracted_trips', `trip_${reservation.reservationCode}`), {
        departureDate,
        pickupOrigin: updatedLogistics.pickupOrigin,
        confirmedPickupTime: updatedLogistics.confirmedPickupTime,
        coordinatorName: updatedLogistics.coordinatorName,
      }).catch(() => {});

      showToast('success', 'Logística, pick-up y asignaciones guardadas y sincronizadas.');
    } catch (err: any) {
      showToast('error', `Error guardando logística: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 3. Pasajeros & Check-in / Embarque
  const handleTogglePassengerCheckin = async (idx: number) => {
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedList = passengers.map((p, i) =>
        i === idx
          ? { ...p, checkedIn: !p.checkedIn, checkedInAt: !p.checkedIn ? nowIso : null }
          : p
      );
      const boardedCount = updatedList.filter((p) => p.checkedIn).length;
      const checkinStatus: NormalizedReservation['voucher']['checkinStatus'] =
        boardedCount >= updatedList.length && updatedList.length > 0
          ? 'boarded'
          : boardedCount > 0
          ? 'partial'
          : 'pending';

      const nextOpStatus: OperationalStatus =
        boardedCount > 0 &&
        ['confirmada_sin_logistica', 'logistica_asignada', 'voucher_enviado'].includes(
          reservation.operationalStatus
        )
          ? 'en_curso'
          : reservation.operationalStatus;

      const updatedVoucher = {
        ...reservation.voucher,
        checkinStatus,
        boardedCount,
        lastCheckinAt: boardedCount > 0 ? nowIso : reservation.voucher.lastCheckinAt || null,
      };

      const targetPax = updatedList[idx];
      await persistReservationUpdate(
        {
          passengersList: updatedList,
          voucher: updatedVoucher,
          operationalStatus: nextOpStatus,
        },
        createTimelineEvent({
          type: 'checkin',
          title: targetPax.checkedIn
            ? `Check-in / Embarque confirmado: ${targetPax.fullName}`
            : `Check-in revertido: ${targetPax.fullName}`,
          detail: `Embarcados: ${boardedCount} de ${updatedList.length} pasajeros`,
          actor: actorName,
          publicVisible: true,
        }),
        {
          passengersList: updatedList,
          voucher: updatedVoucher,
          operationalStatus: nextOpStatus,
        }
      );

      setPassengers(updatedList);
      showToast('success', `Embarque actualizado (${boardedCount}/${updatedList.length}).`);
    } catch (err: any) {
      showToast('error', `Error actualizando check-in: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCheckinAll = async () => {
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const updatedList = passengers.map((p) => ({
        ...p,
        checkedIn: true,
        checkedInAt: p.checkedInAt || nowIso,
      }));
      const updatedVoucher = {
        ...reservation.voucher,
        checkinStatus: 'boarded' as const,
        boardedCount: updatedList.length,
        lastCheckinAt: nowIso,
      };
      const nextOpStatus: OperationalStatus =
        reservation.operationalStatus === 'finalizada' ? 'finalizada' : 'en_curso';

      await persistReservationUpdate(
        {
          passengersList: updatedList,
          voucher: updatedVoucher,
          operationalStatus: nextOpStatus,
        },
        createTimelineEvent({
          type: 'checkin',
          title: `Embarque completo (${updatedList.length}/${updatedList.length} pasajeros a bordo)`,
          actor: actorName,
          publicVisible: true,
        }),
        {
          passengersList: updatedList,
          voucher: updatedVoucher,
          operationalStatus: nextOpStatus,
        }
      );
      setPassengers(updatedList);
      showToast('success', 'Todos los pasajeros marcados a bordo.');
    } catch (err: any) {
      showToast('error', `Error en check-in masivo: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePassengersEdits = async () => {
    setSaving(true);
    try {
      const lead = passengers[0];
      await persistReservationUpdate(
        {
          passengersList: passengers,
          passengerNames: passengers.map((p) => p.fullName),
          cantidadPersonas: passengers.length,
          paxCount: passengers.length,
          ...(lead ? { nombrePasajero: lead.fullName, dniPasajero: lead.dni } : {}),
        },
        createTimelineEvent({
          type: 'note',
          title: 'Manifiesto de pasajeros actualizado',
          detail: `${passengers.length} pasajeros registrados`,
          actor: actorName,
          publicVisible: false,
        }),
        {
          passengersList: passengers,
          cantidadPersonas: passengers.length,
          ...(lead ? { nombrePasajero: lead.fullName, dniPasajero: lead.dni } : {}),
        }
      );
      showToast('success', 'Manifiesto de pasajeros guardado.');
    } catch (err: any) {
      showToast('error', `Error guardando manifiesto: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 4. Reprogramar Fecha
  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRescheduleDate) return;
    setSaving(true);
    try {
      const previousDate = reservation.departureDate || 'Sin fecha';
      await persistReservationUpdate(
        {
          rescheduledFromDate: previousDate,
          departureDate: newRescheduleDate,
          bookingDate: newRescheduleDate,
          operationalStatus: 'reprogramada',
          'logistics.pickupConfirmed': false,
        },
        createTimelineEvent({
          type: 'rescheduled',
          title: `Salida reprogramada: ${previousDate} → ${newRescheduleDate}`,
          detail: rescheduleReason.trim() || 'Reprogramación operativa',
          actor: actorName,
          publicVisible: true,
        }),
        {
          rescheduledFromDate: previousDate,
          departureDate: newRescheduleDate,
          operationalStatus: 'reprogramada',
          logistics: { ...reservation.logistics, pickupConfirmed: false },
        }
      );
      setDepartureDate(newRescheduleDate);
      setPickupConfirmed(false);
      setShowRescheduleBox(false);
      setRescheduleReason('');
      showToast('success', `Reserva reprogramada al ${newRescheduleDate}.`);
    } catch (err: any) {
      showToast('error', `Error al reprogramar: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 5. Cancelar / Arrepentimiento
  const handleCancelReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelReason.trim()) return;
    setSaving(true);
    try {
      await persistReservationUpdate(
        {
          estado: 'Cancelada',
          status: 'Cancelada',
          operationalStatus: 'cancelada',
          cancellationReason: cancelReason.trim(),
        },
        createTimelineEvent({
          type: 'cancelled',
          title: 'Reserva cancelada',
          detail: cancelReason.trim(),
          actor: actorName,
          publicVisible: true,
        }),
        {
          estado: 'Cancelada',
          operationalStatus: 'cancelada',
          cancellationReason: cancelReason.trim(),
        }
      );
      setShowCancelBox(false);
      setCancelReason('');
      showToast('success', 'Reserva cancelada y registrada en bitácora.');
    } catch (err: any) {
      showToast('error', `Error al cancelar: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 6. Marcar Comisión B2B/Afiliado como liquidada
  const handleToggleCommissionStatus = async () => {
    setSaving(true);
    try {
      const nextStatus: 'pending' | 'paid' =
        reservation.commercial.commissionStatus === 'paid' ? 'pending' : 'paid';
      const updatedCommercial = { ...reservation.commercial, commissionStatus: nextStatus };

      await persistReservationUpdate(
        {
          commissionStatus: nextStatus,
          hotelCommissionStatus: nextStatus === 'paid' ? 'Cobrada' : 'Pendiente',
          commercial: updatedCommercial,
        },
        createTimelineEvent({
          type: 'note',
          title:
            nextStatus === 'paid'
              ? `Comisión aliado marcada como Liquidada ($${(reservation.commercial.commissionAmount || 0).toLocaleString('es-AR')})`
              : 'Comisión aliado revertida a Pendiente',
          actor: actorName,
          publicVisible: false,
        }),
        { commercial: updatedCommercial }
      );
      showToast('success', `Estado de comisión actualizado a ${nextStatus === 'paid' ? 'Liquidada' : 'Pendiente'}.`);
    } catch (err: any) {
      showToast('error', `Error actualizando comisión: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 7. Agregar Nota Interna a Bitácora
  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const note = internalNoteText.trim();
    if (!note) return;
    setSaving(true);
    try {
      await persistReservationUpdate(
        {},
        createTimelineEvent({
          type: 'note',
          title: 'Nota operativa interna',
          detail: note,
          actor: actorName,
          publicVisible: false,
        })
      );
      setInternalNoteText('');
      showToast('success', 'Nota registrada en la trazabilidad.');
    } catch (err: any) {
      showToast('error', `Error guardando nota: ${err?.message || 'Error'}`);
    } finally {
      setSaving(false);
    }
  };

  // 8. Envío Híbrido WhatsApp (Intenta Meta Cloud API, fallback automático a wa.me + registro en Timeline)
  const handleDispatchWhatsApp = async (params: {
    key: string;
    label: string;
    phone: string;
    message: string;
    markVoucherSent?: boolean;
    preferManualLink?: boolean;
  }) => {
    const cleanPhone = params.phone.replace(/\D/g, '');
    if (!cleanPhone) {
      showToast('error', 'Cargá primero el número de teléfono destinatario.');
      return;
    }

    setSendingWaKey(params.key);
    const waDigits =
      cleanPhone.length === 10
        ? `549${cleanPhone}`
        : cleanPhone.startsWith('0')
        ? `549${cleanPhone.slice(1)}`
        : cleanPhone;
    const directWaUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(params.message)}`;

    let deliveredViaApi = false;
    try {
      if (!params.preferManualLink) {
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        if (idToken) {
          const resp = await fetch('/api/experiences/reservations/notify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              recipientPhone: waDigits,
              message: params.message,
              previewUrl: true,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data?.deliveredViaApi) {
            deliveredViaApi = true;
          }
        }
      }

      if (!deliveredViaApi) {
        window.open(directWaUrl, '_blank', 'noopener,noreferrer');
      }

      const nowIso = new Date().toISOString();
      const extraUpdates: Record<string, any> = {};
      let nextVoucher = reservation.voucher;
      let nextOpStatus = reservation.operationalStatus;

      if (params.markVoucherSent) {
        nextVoucher = {
          ...reservation.voucher,
          voucherSentAt: nowIso,
          voucherSentChannel: deliveredViaApi ? 'whatsapp_api' : 'whatsapp_link',
        };
        extraUpdates.voucher = nextVoucher;
        if (
          reservation.operationalStatus === 'confirmada_sin_logistica' ||
          reservation.operationalStatus === 'logistica_asignada'
        ) {
          nextOpStatus = 'voucher_enviado';
          extraUpdates.operationalStatus = nextOpStatus;
        }
      }

      await persistReservationUpdate(
        extraUpdates,
        createTimelineEvent({
          type: params.markVoucherSent ? 'voucher_sent' : 'whatsapp_sent',
          title: `${params.label} ${deliveredViaApi ? '(WhatsApp API)' : '(WhatsApp Web/App)'}`,
          detail: `Destinatario: ${params.phone}`,
          actor: actorName,
          channel: deliveredViaApi ? 'whatsapp_api' : 'whatsapp_link',
          publicVisible: Boolean(params.markVoucherSent),
        }),
        {
          voucher: nextVoucher,
          operationalStatus: nextOpStatus,
        }
      );

      // Auditoría opcional
      await addDoc(collection(db, 'audit_logs'), {
        module: 'experience_reservations',
        action: params.key,
        reservationCode: reservation.reservationCode,
        actor: actorName,
        deliveredViaApi,
        createdAt: nowIso,
      }).catch(() => {});

      showToast(
        'success',
        deliveredViaApi
          ? `✅ Enviado automáticamente por Meta WhatsApp API (${params.label}).`
          : `📱 Abierto en WhatsApp y registrado en la trazabilidad (${params.label}).`
      );
    } catch (err: any) {
      showToast('error', `Error enviando aviso: ${err?.message || 'Error'}`);
    } finally {
      setSendingWaKey(null);
    }
  };

  const unitMeta = BUSINESS_UNIT_META[reservation.businessUnit];
  const opMeta = OPERATIONAL_STATUS_META[reservation.operationalStatus];
  const fin = reservation.financials;
  const totalCommission = reservation.commercial.commissionAmount || 0;
  const estimatedMargin = fin.totalPrice - (Number(netCostSupplier) || 0) - totalCommission;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-3xl bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* CABECERA DEL EXPEDIENTE */}
        <div className="bg-slate-900 text-white px-6 py-5 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-black text-sm px-2.5 py-0.5 rounded-lg bg-white/15 border border-white/20">
                {reservation.reservationCode}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${unitMeta.badgeClass}`}>
                {unitMeta.label}
              </span>
              <span className="text-[11px] text-slate-300 font-semibold">
                · {CHANNEL_LABELS[reservation.channel]}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight truncate">
              {reservation.tourTitle}
            </h2>
            <p className="text-xs text-slate-300 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-sky-400" />
                {reservation.nombrePasajero} ({reservation.cantidadPersonas} pax)
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-amber-400" />
                {reservation.departureDate || 'Fecha a coordinar'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${opMeta.badgeClass}`}>
                {opMeta.shortLabel}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* TOAST */}
        {toast && (
          <div
            className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between shrink-0 ${
              toast.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-b border-rose-200'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="font-black ml-4">
              ✕
            </button>
          </div>
        )}

        {/* TABS */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0 text-xs font-bold">
          {[
            { id: 'resumen' as DrawerTab, label: 'Resumen & Ciclo', icon: Sparkles },
            { id: 'logistica' as DrawerTab, label: 'Pick-up & Despacho', icon: Bus },
            {
              id: 'pasajeros' as DrawerTab,
              label: `Pasajeros & Check-in (${reservation.voucher.boardedCount}/${reservation.cantidadPersonas})`,
              icon: ClipboardCheck,
            },
            { id: 'finanzas' as DrawerTab, label: 'Finanzas & Saldo', icon: DollarSign },
            {
              id: 'bitacora' as DrawerTab,
              label: `WhatsApp & Bitácora (${reservation.timeline.length})`,
              icon: History,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl whitespace-nowrap transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* CONTENIDO SCROLLEABLE */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white">
          {/* =================================================================
              TAB 1: RESUMEN & CICLO OPERATIVO
              ================================================================= */}
          {activeTab === 'resumen' && (
            <div className="space-y-5">
              {/* PIPELINE OPERATIVO INTERACTIVO */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Ciclo de Vida Operativo (clic para avanzar estado)
                  </span>
                  <span className="text-[11px] font-bold text-slate-500">
                    Comercial: <strong className="text-slate-900">{reservation.estado}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {OPERATIONAL_FLOW.map((st) => {
                    const meta = OPERATIONAL_STATUS_META[st];
                    const isCurrent = reservation.operationalStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={saving}
                        onClick={() => handleChangeOperationalStatus(st)}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          isCurrent
                            ? 'bg-slate-900 text-white border-slate-900 shadow-sm ring-2 ring-sky-400/40'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                          <span className="text-[11px] font-black">{meta.shortLabel}</span>
                        </div>
                        <p
                          className={`text-[10px] mt-1 line-clamp-1 ${
                            isCurrent ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowRescheduleBox((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CalendarClock className="h-3.5 w-3.5" /> Reprogramar Fecha
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeOperationalStatus('no_show')}
                    disabled={saving}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> Marcar No-Show
                  </button>
                  {reservation.estado !== 'Confirmada' && reservation.estado !== 'Cancelada' && (
                    <button
                      type="button"
                      onClick={() => onOpenExtendTTL(reservation)}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" /> Prorrogar Time-to-Pay
                    </button>
                  )}
                  {reservation.estado !== 'Cancelada' && (
                    <button
                      type="button"
                      onClick={() => setShowCancelBox((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-[11px] font-bold inline-flex items-center gap-1.5 ml-auto cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" /> Cancelar / Arrepentimiento
                    </button>
                  )}
                </div>

                {/* FORM REPROGRAMAR */}
                {showRescheduleBox && (
                  <form
                    onSubmit={handleReschedule}
                    className="mt-2 p-3.5 rounded-xl bg-orange-50 border border-orange-200 space-y-2.5 text-xs"
                  >
                    <span className="font-black text-orange-900 block">
                      Reprogramar Fecha de Salida
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={newRescheduleDate}
                        onChange={(e) => setNewRescheduleDate(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-orange-300 bg-white font-bold"
                      />
                      <input
                        type="text"
                        value={rescheduleReason}
                        onChange={(e) => setRescheduleReason(e.target.value)}
                        placeholder="Motivo (ej: clima, pedido pasajero)"
                        className="px-3 py-2 rounded-xl border border-orange-300 bg-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRescheduleBox(false)}
                        className="px-3 py-1.5 rounded-lg bg-white text-slate-600 font-bold"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 rounded-lg bg-orange-600 text-white font-bold hover:bg-orange-700"
                      >
                        Confirmar Nueva Fecha
                      </button>
                    </div>
                  </form>
                )}

                {/* FORM CANCELAR */}
                {showCancelBox && (
                  <form
                    onSubmit={handleCancelReservation}
                    className="mt-2 p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2.5 text-xs"
                  >
                    <span className="font-black text-red-900 block">
                      Cancelar Reserva / Registrar Botón de Arrepentimiento
                    </span>
                    <input
                      type="text"
                      required
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Motivo obligatorio (ej: arrepentimiento Ley 24.240, vencimiento TTL, clima...)"
                      className="w-full px-3 py-2 rounded-xl border border-red-300 bg-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCancelBox(false)}
                        className="px-3 py-1.5 rounded-lg bg-white text-slate-600 font-bold"
                      >
                        Volver
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                      >
                        Confirmar Cancelación
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* TARJETA PORTAL PÚBLICO DEL PASAJERO (/mi-reserva) */}
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Enlace de Seguimiento &amp; Voucher QR del Pasajero
                  </span>
                  <a
                    href={templates.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-black text-sky-700 hover:underline"
                  >
                    Abrir Portal <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={templates.trackingUrl}
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs font-mono text-slate-700 truncate"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(templates.trackingUrl);
                      setCopiedTracking(true);
                      setTimeout(() => setCopiedTracking(false), 2000);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedTracking ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedTracking ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </div>

              {/* RESUMEN 360° */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Titular &amp; Contacto
                  </span>
                  <p className="text-sm font-black text-slate-900">{reservation.nombrePasajero}</p>
                  <p className="text-slate-600 font-mono">{reservation.telefonoPasajero || 'Sin teléfono'}</p>
                  <p className="text-slate-500">{reservation.emailPasajero || 'Sin email'}</p>
                  {reservation.dniPasajero && (
                    <p className="text-slate-500">DNI: {reservation.dniPasajero}</p>
                  )}
                  {reservation.commercial.partnerName && (
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-rose-700 font-bold">
                      <Building2 className="h-3.5 w-3.5" />
                      <span>Aliado B2B: {reservation.commercial.partnerName}</span>
                    </div>
                  )}
                  {reservation.commercial.affiliateRef && (
                    <p className="text-indigo-700 font-bold">
                      Ref. Afiliado: {reservation.commercial.affiliateRef}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Logística Actual &amp; Saldo
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Pick-up:</span>
                    <span className="font-bold text-slate-900 text-right max-w-[65%] truncate">
                      {reservation.logistics.pickupOrigin}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Hora Pick-up:</span>
                    <span className="font-bold text-emerald-700">
                      {reservation.logistics.confirmedPickupTime || 'Sin asignar'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Guía / Móvil:</span>
                    <span className="font-bold text-slate-800 text-right">
                      {reservation.logistics.coordinatorName || 'Pendiente'}
                      {reservation.logistics.vehicleLabel ? ` · ${reservation.logistics.vehicleLabel}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Saldo Pendiente:</span>
                    <span
                      className={`font-black ${
                        fin.balanceDue > 0 ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    >
                      {fin.balanceDue > 0
                        ? `$${fin.balanceDue.toLocaleString('es-AR')} ${fin.currency}`
                        : 'Saldado 100%'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: LOGÍSTICA, PICK-UP, GUÍA, MÓVIL & PRESTADOR
              ================================================================= */}
          {activeTab === 'logistica' && (
            <form onSubmit={handleSaveLogistics} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Fecha de Salida</label>
                  <input
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Horario General de Salida</label>
                  <input
                    type="text"
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    placeholder="Ej: 08:00 hs"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-sky-600" />
                  Coordinación de Pick-up (Retiro de Pasajeros)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-600 mb-1">Hotel / Dirección de Retiro</label>
                    <input
                      type="text"
                      value={pickupOrigin}
                      onChange={(e) => setPickupOrigin(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Habitación / Ref.</label>
                    <input
                      type="text"
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="Ej: Hab. 304"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Hora Confirmada Pick-up</label>
                    <input
                      type="text"
                      value={confirmedPickupTime}
                      onChange={(e) => setConfirmedPickupTime(e.target.value)}
                      placeholder="Ej: 07:45 hs"
                      className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white font-black text-sky-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Zona / Sector</label>
                    <input
                      type="text"
                      value={pickupZone}
                      onChange={(e) => setPickupZone(e.target.value)}
                      placeholder="Centro / Parque 9 de Julio / YB"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Orden de Ruta (#)</label>
                    <input
                      type="number"
                      min={0}
                      value={pickupOrder}
                      onChange={(e) => setPickupOrder(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pickupConfirmed}
                    onChange={(e) => setPickupConfirmed(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  <span className="font-bold text-emerald-800">
                    Pick-up verificado y confirmado con el hotel / pasajero
                  </span>
                </label>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                  Guía / Coordinador, Chofer &amp; Unidad
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Seleccionar Coordinador</label>
                    <select
                      value={coordinatorId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCoordinatorId(val);
                        const match = coordinators.find((c) => c.id === val);
                        if (match) {
                          setCoordinatorName(match.name);
                          setCoordinatorPhone(match.phone);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="">Manual / Sin seleccionar</option>
                      {coordinators.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.status || 'Disponible'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Nombre Guía / Coord.</label>
                    <input
                      type="text"
                      value={coordinatorName}
                      onChange={(e) => setCoordinatorName(e.target.value)}
                      placeholder="Nombre del guía"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">WhatsApp Guía</label>
                    <input
                      type="tel"
                      value={coordinatorPhone}
                      onChange={(e) => setCoordinatorPhone(e.target.value)}
                      placeholder="+54 9 381..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Unidad / Patente</label>
                    <input
                      type="text"
                      value={vehicleLabel}
                      onChange={(e) => setVehicleLabel(e.target.value)}
                      placeholder="Sprinter 19 Pax · AF-820-KL"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Nombre del Chofer</label>
                    <input
                      type="text"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Ej: Carlos Albornoz"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Teléfono Chofer</label>
                    <input
                      type="tel"
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      placeholder="+54 9 381..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-purple-600" />
                  Prestador / Operador Local &amp; Costo Neto
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Prestador Receptivo</label>
                    <input
                      list="providers-datalist"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                      placeholder="Operador o flota local"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                    <datalist id="providers-datalist">
                      {providers.map((p) => (
                        <option key={p.id} value={p.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Localizador / PNR</label>
                    <input
                      type="text"
                      value={supplierLocator}
                      onChange={(e) => setSupplierLocator(e.target.value)}
                      placeholder="Ej: LOC-NOA-991"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      Costo Neto Prestador ({fin.currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={netCostSupplier}
                      onChange={(e) => setNetCostSupplier(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-black text-purple-800"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={supplierPaid}
                    onChange={(e) => setSupplierPaid(e.target.checked)}
                    className="h-4 w-4 rounded accent-purple-600"
                  />
                  <span className="font-bold text-purple-900">Servicio liquidado / pagado al prestador</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">
                  Instrucciones / Observaciones Operativas (visible para el guía en hoja de ruta)
                </label>
                <textarea
                  rows={2}
                  value={operationalNotes}
                  onChange={(e) => setOperationalNotes(e.target.value)}
                  placeholder="Ej: Pasajero celíaco, silla para niño, requiere factura A, esperar en puerta lateral..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs inline-flex items-center gap-2 shadow-md transition cursor-pointer disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Guardar Logística &amp; Sincronizar Portal Pasajero</span>
                </button>
              </div>
            </form>
          )}

          {/* =================================================================
              TAB 3: PASAJEROS & CHECK-IN / EMBARQUE
              ================================================================= */}
          {activeTab === 'pasajeros' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                <div>
                  <span className="font-black text-emerald-900 text-sm block">
                    Control de Embarque ({reservation.voucher.boardedCount} / {passengers.length} a bordo)
                  </span>
                  <span className="text-emerald-700">
                    Cada check-in queda registrado con hora exacta y actualiza el estado del pasajero en vivo.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCheckinAll}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" /> Marcar Todos a Bordo
                </button>
              </div>

              <div className="space-y-2.5">
                {passengers.map((pax, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl border p-3.5 transition ${
                      pax.checkedIn
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <span className="font-black text-slate-800">
                        Pasajero #{idx + 1} {idx === 0 ? '(Titular)' : ''}
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleTogglePassengerCheckin(idx)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                          pax.checkedIn
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-white border border-slate-300 text-slate-700 hover:border-emerald-500 hover:text-emerald-700'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {pax.checkedIn
                          ? `A Bordo (${pax.checkedInAt ? new Date(pax.checkedInAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : 'OK'})`
                          : 'Marcar Check-in'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={pax.fullName}
                        onChange={(e) =>
                          setPassengers((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item))
                          )
                        }
                        placeholder="Nombre y Apellido"
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                      />
                      <input
                        type="text"
                        value={pax.dni}
                        onChange={(e) =>
                          setPassengers((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, dni: e.target.value } : item))
                          )
                        }
                        placeholder="DNI / Pasaporte"
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                      />
                      <input
                        type="text"
                        value={pax.dietaryRestrictions || ''}
                        onChange={(e) =>
                          setPassengers((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, dietaryRestrictions: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Dieta / Alergias / Notas"
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setPassengers((prev) => [
                      ...prev,
                      {
                        fullName: '',
                        dni: '',
                        dietaryRestrictions: 'Ninguna',
                        isTitular: false,
                        checkedIn: false,
                        checkedInAt: null,
                      },
                    ])
                  }
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar Pasajero
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSavePassengersEdits}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="h-4 w-4" /> Guardar Cambios Manifiesto
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 4: FINANZAS, COBROS & RENTABILIDAD
              ================================================================= */}
          {activeTab === 'finanzas' && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                  <span className="text-[10px] font-bold text-slate-400 block">TOTAL VENTA</span>
                  <span className="text-lg font-black text-slate-900">
                    ${fin.totalPrice.toLocaleString('es-AR')}
                  </span>
                  <span className="text-[10px] text-slate-500 block">{fin.currency}</span>
                </div>
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
                  <span className="text-[10px] font-bold text-emerald-700 block">ABONADO</span>
                  <span className="text-lg font-black text-emerald-800">
                    ${fin.paidAmount.toLocaleString('es-AR')}
                  </span>
                  <span className="text-[10px] text-emerald-700 block">{reservation.estado}</span>
                </div>
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5">
                  <span className="text-[10px] font-bold text-amber-700 block">SALDO A COBRAR</span>
                  <span className="text-lg font-black text-amber-800">
                    ${fin.balanceDue.toLocaleString('es-AR')}
                  </span>
                  <span className="text-[10px] text-amber-700 block">
                    {fin.balanceDue > 0 ? 'Pendiente' : 'Saldado'}
                  </span>
                </div>
                <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5">
                  <span className="text-[10px] font-bold text-indigo-700 block">MARGEN NETO EST.</span>
                  <span className="text-lg font-black text-indigo-900">
                    ${estimatedMargin.toLocaleString('es-AR')}
                  </span>
                  <span className="text-[10px] text-indigo-700 block">
                    Costo: ${(Number(netCostSupplier) || 0).toLocaleString('es-AR')} · Com: $
                    {totalCommission.toLocaleString('es-AR')}
                  </span>
                </div>
              </div>

              {fin.balanceDue > 0 && reservation.estado !== 'Cancelada' && (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenMercadoPago(reservation)}
                    className="flex-1 py-3 px-4 rounded-2xl bg-[#009EE3] hover:bg-[#0087c4] text-white font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4" />
                    Generar Link / QR Mercado Pago (${fin.balanceDue.toLocaleString('es-AR')})
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenManualPayment(reservation)}
                    className="flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <DollarSign className="h-4 w-4" />
                    Registrar Cobro Manual (Efectivo / Transf.)
                  </button>
                </div>
              )}

              {/* COMISIÓN B2B / AFILIADO */}
              {(reservation.commercial.partnerName ||
                reservation.commercial.affiliateRef ||
                totalCommission > 0) && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase text-rose-700 block">
                      Atribución Comercial &amp; Comisión
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {reservation.commercial.partnerName ||
                        `Afiliado: ${reservation.commercial.affiliateRef}`}{' '}
                      ({reservation.commercial.commissionPct || 0}% = $
                      {totalCommission.toLocaleString('es-AR')} {fin.currency})
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleToggleCommissionStatus}
                    className={`px-3.5 py-2 rounded-xl font-black text-xs cursor-pointer ${
                      reservation.commercial.commissionStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                  >
                    {reservation.commercial.commissionStatus === 'paid'
                      ? '✓ Comisión Liquidada'
                      : 'Marcar Comisión Liquidada'}
                  </button>
                </div>
              )}

              {/* HISTORIAL DE PAGOS */}
              <div className="space-y-2">
                <h4 className="font-black text-slate-800 uppercase text-[11px] tracking-wider">
                  Movimientos y Pagos Acreditados ({fin.paymentsHistory.length})
                </h4>
                {fin.paymentsHistory.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-400">
                    Todavía no se registraron cobros en esta reserva.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                        <tr>
                          <th className="p-3">Fecha</th>
                          <th className="p-3">Medio / Referencia</th>
                          <th className="p-3">Concepto</th>
                          <th className="p-3 text-right">Importe</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {fin.paymentsHistory.map((p, i) => (
                          <tr key={p.id || i}>
                            <td className="p-3 font-mono text-[11px] text-slate-500">
                              {new Date(p.date).toLocaleString('es-AR')}
                            </td>
                            <td className="p-3 font-bold text-slate-800">
                              {p.method}
                              {p.mpPaymentId && (
                                <span className="block font-mono text-[10px] text-sky-600">
                                  MP #{p.mpPaymentId}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-slate-600">{p.concept || 'Cobro'}</td>
                            <td className="p-3 text-right font-black text-emerald-700">
                              +${Number(p.amount).toLocaleString('es-AR')} {p.currency || fin.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 5: WHATSAPP DISPATCH & BITÁCORA DE TRAZABILIDAD
              ================================================================= */}
          {activeTab === 'bitacora' && (
            <div className="space-y-6 text-xs">
              {/* CENTRO DE DESPACHO WHATSAPP 1-CLIC */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    Despacho Operativo 1-Clic (WhatsApp Cloud API / WhatsApp Web)
                  </span>
                  {reservation.voucher.voucherSentAt && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-white px-2.5 py-0.5 rounded-full border border-emerald-200">
                      Voucher enviado: {new Date(reservation.voucher.voucherSentAt).toLocaleString('es-AR')}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={sendingWaKey !== null}
                    onClick={() =>
                      handleDispatchWhatsApp({
                        key: 'passenger_confirm',
                        label: 'Confirmación + /mi-reserva al Pasajero',
                        phone: reservation.telefonoPasajero,
                        message: templates.passengerConfirmation,
                      })
                    }
                    className="p-3 rounded-xl bg-white border border-emerald-200 hover:border-emerald-400 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div>
                      <span className="font-black text-slate-900 block">1. Confirmación + Link Seguimiento</span>
                      <span className="text-[10px] text-slate-500">
                        Para: {reservation.nombrePasajero} ({reservation.telefonoPasajero || 'sin tel.'})
                      </span>
                    </div>
                    {sendingWaKey === 'passenger_confirm' ? (
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600 shrink-0" />
                    ) : (
                      <Send className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={sendingWaKey !== null}
                    onClick={() =>
                      handleDispatchWhatsApp({
                        key: 'passenger_pickup',
                        label: 'Voucher QR + Horario Pick-up al Pasajero',
                        phone: reservation.telefonoPasajero,
                        message: templates.passengerPickupVoucher,
                        markVoucherSent: true,
                      })
                    }
                    className="p-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-left flex items-center justify-between gap-2 transition shadow-xs cursor-pointer"
                  >
                    <div>
                      <span className="font-black block">2. Enviar Voucher QR + Pick-up Confirmado</span>
                      <span className="text-[10px] text-emerald-100">
                        Marca "Voucher Enviado" en trazabilidad automáticamente
                      </span>
                    </div>
                    {sendingWaKey === 'passenger_pickup' ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    ) : (
                      <Send className="h-4 w-4 shrink-0" />
                    )}
                  </button>

                  {fin.balanceDue > 0 && (
                    <button
                      type="button"
                      disabled={sendingWaKey !== null}
                      onClick={() =>
                        handleDispatchWhatsApp({
                          key: 'passenger_balance',
                          label: 'Recordatorio de Saldo al Pasajero',
                          phone: reservation.telefonoPasajero,
                          message: templates.passengerBalanceLink,
                        })
                      }
                      className="p-3 rounded-xl bg-white border border-amber-200 hover:border-amber-400 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <div>
                        <span className="font-black text-amber-900 block">
                          3. Enviar Recordatorio / Link de Saldo
                        </span>
                        <span className="text-[10px] text-amber-700">
                          Saldo: ${fin.balanceDue.toLocaleString('es-AR')} {fin.currency}
                        </span>
                      </div>
                      <CreditCard className="h-4 w-4 text-amber-600 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={sendingWaKey !== null}
                    onClick={() =>
                      handleDispatchWhatsApp({
                        key: 'guide_order',
                        label: 'Orden de Servicio al Guía / Chofer',
                        phone: coordinatorPhone || driverPhone,
                        message: templates.guideOrder,
                      })
                    }
                    className="p-3 rounded-xl bg-white border border-indigo-200 hover:border-indigo-400 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div>
                      <span className="font-black text-indigo-900 block">
                        4. Enviar Orden de Pick-up al Guía / Chofer
                      </span>
                      <span className="text-[10px] text-indigo-600">
                        {coordinatorName || driverName || 'Asigná teléfono en pestaña Pick-up'} (
                        {coordinatorPhone || driverPhone || 'sin tel.'})
                      </span>
                    </div>
                    <Bus className="h-4 w-4 text-indigo-600 shrink-0" />
                  </button>
                </div>

                {/* Aviso rápido a Recepción de Hotel */}
                <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-emerald-700" />
                  <input
                    type="tel"
                    value={hotelContactPhone}
                    onChange={(e) => setHotelContactPhone(e.target.value)}
                    placeholder="Tel. Recepción Hotel (ej: +54 9 381...)"
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={sendingWaKey !== null || !hotelContactPhone.trim()}
                    onClick={() =>
                      handleDispatchWhatsApp({
                        key: 'hotel_notice',
                        label: 'Aviso Pick-up a Recepción Hotel',
                        phone: hotelContactPhone,
                        message: templates.hotelReceptionNotice,
                      })
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    Avisar a Recepción Hotel
                  </button>
                </div>
              </div>

              {/* AGREGAR NOTA INTERNA */}
              <form onSubmit={handleAddInternalNote} className="flex gap-2">
                <input
                  type="text"
                  value={internalNoteText}
                  onChange={(e) => setInternalNoteText(e.target.value)}
                  placeholder="Agregar nota interna en la bitácora (no visible para el pasajero)..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
                />
                <button
                  type="submit"
                  disabled={saving || !internalNoteText.trim()}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Registrar
                </button>
              </form>

              {/* LÍNEA DE TIEMPO INMUTABLE */}
              <div className="space-y-2.5">
                <h4 className="font-black text-slate-700 uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                  <History className="h-4 w-4 text-slate-500" />
                  Bitácora de Trazabilidad Completa ({reservation.timeline.length} eventos)
                </h4>

                <div className="space-y-2">
                  {[...reservation.timeline].reverse().map((evt) => (
                    <div
                      key={evt.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3"
                    >
                      <div
                        className={`h-2.5 w-2.5 rounded-full mt-1 shrink-0 ${
                          evt.type === 'payment_approved' || evt.type === 'payment_manual'
                            ? 'bg-emerald-500'
                            : evt.type === 'cancelled' || evt.type === 'payment_rejected'
                            ? 'bg-red-500'
                            : evt.type === 'voucher_sent' || evt.type === 'whatsapp_sent'
                            ? 'bg-violet-500'
                            : evt.type === 'checkin'
                            ? 'bg-teal-500'
                            : evt.type === 'note'
                            ? 'bg-slate-400'
                            : 'bg-sky-500'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-black text-slate-900">{evt.title}</span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(evt.timestamp).toLocaleString('es-AR')}
                          </span>
                        </div>
                        {evt.detail && <p className="text-slate-600 mt-0.5">{evt.detail}</p>}
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                          <span>Por: <strong className="text-slate-600">{evt.actor}</strong></span>
                          {evt.publicVisible === false && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-bold">
                              Solo Interno
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER DEL DRAWER */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 flex items-center justify-between shrink-0 text-xs">
          <a
            href={templates.trackingUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-bold text-sky-700 hover:underline"
          >
            <FileText className="h-4 w-4" />
            Ver Voucher Público / Imprimir
            <Printer className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
          >
            Cerrar Expediente
          </button>
        </div>
      </div>
    </div>
  );
}
