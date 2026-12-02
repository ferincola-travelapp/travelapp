'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Ticket,
  Plus,
  Search,
  DollarSign,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  CreditCard,
  Printer,
  Trash2,
  ArrowLeft,
  RefreshCw,
  Sparkles,
  MapPin,
  Users,
  Eye,
  Smartphone,
  Copy,
  Check,
  ExternalLink,
  ClipboardList,
  Bus,
  UserCheck,
  Building2,
  QrCode,
  Layers,
} from 'lucide-react';
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  setDoc,
  addDoc,
  deleteDoc,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { getTimeRemainingInfo } from '@/types/experiences';
import {
  BUSINESS_UNIT_META,
  CHANNEL_LABELS,
  OPERATIONAL_STATUS_META,
  ExperienceBusinessUnit,
  NormalizedReservation,
  OperationalStatus,
  PaymentHistoryEntry,
  buildPublicReservationProjection,
  buildTrackingUrl,
  createTimelineEvent,
  normalizeReservationDoc,
} from '@/lib/experience-reservations';
import {
  CoordinatorOption,
  ProviderOption,
  ReservationDetailDrawer,
} from '@/components/experiences/ReservationDetailDrawer';
import { DailyDispatchBoard } from '@/components/experiences/DailyDispatchBoard';

interface SupplierDeadlineItem {
  id: string;
  reservationId: string;
  reservationCode: string;
  passengerName: string;
  serviceId: string;
  category: string;
  providerName: string;
  bookingLocator: string;
  description?: string;
  amountToPay: number;
  currency: string;
  deadlineDate: string;
  status: 'Pendiente' | 'Señado' | 'Pagado';
  branchId?: string;
  branchName?: string;
  createdAt?: string;
}

const PIPELINE_STAGES: OperationalStatus[] = [
  'pendiente_pago',
  'confirmada_sin_logistica',
  'logistica_asignada',
  'voucher_enviado',
  'en_curso',
  'finalizada',
];

export default function ExperiencesReservationsPage() {
  const [viewMode, setViewMode] = useState<'reservations' | 'daily_dispatch' | 'supplier_deadlines'>(
    'reservations'
  );
  const [reservations, setReservations] = useState<NormalizedReservation[]>([]);
  const [supplierDeadlines, setSupplierDeadlines] = useState<SupplierDeadlineItem[]>([]);
  const [coordinators, setCoordinators] = useState<CoordinatorOption[]>([]);
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<'all' | ExperienceBusinessUnit>('all');
  const [opStageFilter, setOpStageFilter] = useState<'all' | OperationalStatus>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [currencyFilter, setCurrencyFilter] = useState<string>('all');
  const [departureDateFilter, setDepartureDateFilter] = useState<string>('');

  // Slide-over Expediente Operativo 360°
  const [activeDetailId, setActiveDetailId] = useState<string | null>(null);

  // Modal: Registrar Cobro / Saldo Pasajero
  const [selectedResForPayment, setSelectedResForPayment] = useState<NormalizedReservation | null>(
    null
  );
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('Transferencia Bancaria');
  const [paymentConcept, setPaymentConcept] = useState<string>('Cobro de Saldo de Reserva');
  const [processingPayment, setProcessingPayment] = useState<boolean>(false);

  // Modal: Registrar Pago a Operador / Proveedor (Payables)
  const [selectedDeadlineForPay, setSelectedDeadlineForPay] =
    useState<SupplierDeadlineItem | null>(null);
  const [operatorPaymentAmount, setOperatorPaymentAmount] = useState<number>(0);
  const [operatorPaymentMethod, setOperatorPaymentMethod] = useState<string>(
    'Transferencia Bancaria'
  );
  const [operatorReceiptRef, setOperatorReceiptRef] = useState<string>('');
  const [savingOperatorPayment, setSavingOperatorPayment] = useState<boolean>(false);

  // Modal: Prorrogar Plazo TTL
  const [selectedResForExtend, setSelectedResForExtend] = useState<NormalizedReservation | null>(
    null
  );
  const [extendedHours, setExtendedHours] = useState<number>(24);
  const [extending, setExtending] = useState<boolean>(false);

  // Modal: Cobro con Mercado Pago (Link + QR)
  const [selectedResForMp, setSelectedResForMp] = useState<NormalizedReservation | null>(null);
  const [mpLoading, setMpLoading] = useState<boolean>(false);
  const [mpCheckoutUrl, setMpCheckoutUrl] = useState<string | null>(null);
  const [mpAmount, setMpAmount] = useState<number>(0);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Modal: Ver Voucher / Manifiesto rápido
  const [selectedResForVoucher, setSelectedResForVoucher] = useState<NormalizedReservation | null>(
    null
  );

  // 1. Sync reservations, supplier deadlines, coordinators & providers in real-time
  useEffect(() => {
    // Sin orderBy en la query para que también traiga docs legacy donde createdAt era Timestamp o faltaba
    const unsubRes = onSnapshot(
      collection(db, 'experience_reservations'),
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => normalizeReservationDoc(d.id, d.data()))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setReservations(list);
        setLoading(false);
      },
      (error) => {
        console.error('Error fetching reservations:', error);
        setLoading(false);
      }
    );

    const unsubDeadlines = onSnapshot(
      collection(db, 'supplier_deadlines'),
      (snap) => {
        const dList: SupplierDeadlineItem[] = [];
        snap.forEach((d) => {
          dList.push({ id: d.id, ...d.data() } as SupplierDeadlineItem);
        });
        setSupplierDeadlines(dList);
      },
      () => {}
    );

    const unsubCoords = onSnapshot(
      collection(db, 'coordinators'),
      (snap) => {
        setCoordinators(
          snap.docs.map((d) => ({
            id: d.id,
            name: d.data().name || 'Coordinador',
            phone: d.data().phone || '',
            email: d.data().email || '',
            status: d.data().status || 'Disponible',
          }))
        );
      },
      () => {}
    );

    const unsubProviders = onSnapshot(
      collection(db, 'tourism_providers'),
      (snap) => {
        setProviders(
          snap.docs.map((d) => ({
            id: d.id,
            name: d.data().name || 'Prestador',
            subCategory: d.data().subCategory || '',
            phone: d.data().phone || '',
            type: d.data().type || '',
          }))
        );
      },
      () => {}
    );

    return () => {
      unsubRes();
      unsubDeadlines();
      unsubCoords();
      unsubProviders();
    };
  }, []);

  const activeDetailReservation = useMemo(
    () => reservations.find((r) => r.id === activeDetailId) || null,
    [reservations, activeDetailId]
  );

  // Handler para generar link + QR de Mercado Pago Checkout Pro
  const handleOpenMpPayment = async (res: NormalizedReservation) => {
    setSelectedResForMp(res);
    const amount = res.financials.balanceDue || res.financials.totalPrice || 0;
    setMpAmount(amount);
    setMpLoading(true);
    setMpCheckoutUrl(null);
    setCopiedLink(false);

    try {
      const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const tokenQuery = res.trackingToken ? `&t=${encodeURIComponent(res.trackingToken)}` : '';
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const resp = await fetch('/api/checkout/preference', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          externalPaymentId: res.reservationCode,
          amount,
          currency: res.financials.currency,
          productName: res.tourTitle,
          reservationId: res.id,
          buyer: {
            name: res.nombrePasajero,
            email: res.emailPasajero || 'pagos@travelapp.ar',
            phone: res.telefonoPasajero,
            docNumber: res.dniPasajero,
          },
          callbackUrl: `${appOrigin}/checkout/success?file=${encodeURIComponent(
            res.reservationCode
          )}${tokenQuery}&type=${res.businessUnit === 'lunaviajera' ? 'lunaviajera' : 'experience'}&amount=${amount}`,
        }),
      });
      const data = await resp.json();
      const mpUrl = data.initPoint || data.checkoutUrl;
      if (data.success && mpUrl) {
        setMpCheckoutUrl(mpUrl);
        // Registrar evento en trazabilidad
        const actor = auth.currentUser?.email || 'Operador Concorde 360';
        const nextTimeline = [
          ...res.timeline,
          createTimelineEvent({
            type: 'payment_initiated',
            title: `Link de pago Mercado Pago generado ($${amount.toLocaleString('es-AR')} ${res.financials.currency})`,
            actor,
            publicVisible: false,
          }),
        ];
        await updateDoc(doc(db, 'experience_reservations', res.id), {
          mpCheckoutUrl: mpUrl,
          'financials.mpCheckoutUrl': mpUrl,
          timeline: nextTimeline,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      } else {
        alert(`Error al generar cobro Mercado Pago: ${data.error || 'Respuesta inválida'}`);
      }
    } catch (err: any) {
      console.error('Error invoking Mercado Pago preference:', err);
      alert(`Error al conectar con Mercado Pago: ${err.message}`);
    } finally {
      setMpLoading(false);
    }
  };

  // KPIs Reservas Clientes (filtradas por unidad si aplica)
  const unitScopedReservations = useMemo(() => {
    if (unitFilter === 'all') return reservations;
    return reservations.filter((r) => r.businessUnit === unitFilter);
  }, [reservations, unitFilter]);

  const totalReservations = unitScopedReservations.length;
  const totalPax = unitScopedReservations
    .filter((r) => r.estado !== 'Cancelada')
    .reduce((s, r) => s + r.cantidadPersonas, 0);

  const totalArsPaid = unitScopedReservations
    .filter((r) => r.financials.currency === 'ARS' && r.estado !== 'Cancelada')
    .reduce((s, r) => s + r.financials.paidAmount, 0);

  const totalUsdPaid = unitScopedReservations
    .filter((r) => r.financials.currency === 'USD' && r.estado !== 'Cancelada')
    .reduce((s, r) => s + r.financials.paidAmount, 0);

  const totalPendingArs = unitScopedReservations
    .filter((r) => r.financials.currency === 'ARS' && r.estado !== 'Cancelada')
    .reduce((s, r) => s + r.financials.balanceDue, 0);

  const totalPendingUsd = unitScopedReservations
    .filter((r) => r.financials.currency === 'USD' && r.estado !== 'Cancelada')
    .reduce((s, r) => s + r.financials.balanceDue, 0);

  // Contadores por Etapa Operativa (Pipeline)
  const pipelineCounts = useMemo(() => {
    const counts: Record<OperationalStatus, number> = {
      pendiente_pago: 0,
      confirmada_sin_logistica: 0,
      logistica_asignada: 0,
      voucher_enviado: 0,
      en_curso: 0,
      finalizada: 0,
      reprogramada: 0,
      no_show: 0,
      cancelada: 0,
    };
    unitScopedReservations.forEach((r) => {
      counts[r.operationalStatus] = (counts[r.operationalStatus] || 0) + 1;
    });
    return counts;
  }, [unitScopedReservations]);

  // KPIs Proveedores (Payables)
  const totalSuppliersPayableUsd = supplierDeadlines
    .filter((d) => d.currency === 'USD' && d.status !== 'Pagado')
    .reduce((s, d) => s + (d.amountToPay || 0), 0);

  const totalSuppliersPayableArs = supplierDeadlines
    .filter((d) => d.currency === 'ARS' && d.status !== 'Pagado')
    .reduce((s, d) => s + (d.amountToPay || 0), 0);

  const urgentDeadlinesCount = supplierDeadlines.filter((d) => {
    if (d.status === 'Pagado') return false;
    const now = new Date().setHours(0, 0, 0, 0);
    const deadline = new Date(d.deadlineDate).setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));
    return diffDays <= 1;
  }).length;

  // Filtered reservations
  const filteredReservations = useMemo(() => {
    return unitScopedReservations.filter((r) => {
      if (opStageFilter !== 'all' && r.operationalStatus !== opStageFilter) return false;
      if (statusFilter !== 'all' && r.estado !== statusFilter) return false;
      if (currencyFilter !== 'all' && r.financials.currency !== currencyFilter) return false;
      if (departureDateFilter && (r.departureDate || '').slice(0, 10) !== departureDateFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const code = r.reservationCode.toLowerCase();
        const name = r.nombrePasajero.toLowerCase();
        const phone = r.telefonoPasajero.toLowerCase();
        const dni = r.dniPasajero.toLowerCase();
        const tour = r.tourTitle.toLowerCase();
        const pickup = r.logistics.pickupOrigin.toLowerCase();
        const partner = (r.commercial.partnerName || '').toLowerCase();
        return (
          code.includes(q) ||
          name.includes(q) ||
          phone.includes(q) ||
          dni.includes(q) ||
          tour.includes(q) ||
          pickup.includes(q) ||
          partner.includes(q)
        );
      }
      return true;
    });
  }, [
    unitScopedReservations,
    opStageFilter,
    statusFilter,
    currencyFilter,
    departureDateFilter,
    searchQuery,
  ]);

  // Action: Registrar Cobro Manual al Pasajero (con timeline + proyección pública + movimiento caja)
  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResForPayment || paymentAmount <= 0) return;

    setProcessingPayment(true);
    try {
      const nowIso = new Date().toISOString();
      const actor = auth.currentUser?.email || 'Operador Concorde 360';
      const currentFin = selectedResForPayment.financials;
      const newPaidAmount = currentFin.paidAmount + Number(paymentAmount);
      const newBalanceDue = Math.max(0, currentFin.totalPrice - newPaidAmount);
      const newStatus = newPaidAmount >= currentFin.totalPrice ? 'Confirmada' : 'Señada';

      const nextOpStatus: OperationalStatus =
        selectedResForPayment.operationalStatus === 'pendiente_pago'
          ? 'confirmada_sin_logistica'
          : selectedResForPayment.operationalStatus;

      const newPaymentItem: PaymentHistoryEntry = {
        id: `man_${Date.now()}`,
        date: nowIso,
        amount: Number(paymentAmount),
        currency: currentFin.currency,
        method: paymentMethod,
        concept: paymentConcept,
        actor,
      };

      const updatedHistory = [...currentFin.paymentsHistory, newPaymentItem];
      const nextTimeline = [
        ...selectedResForPayment.timeline,
        createTimelineEvent({
          type: 'payment_manual',
          title: `Cobro registrado ($${Number(paymentAmount).toLocaleString('es-AR')} ${currentFin.currency})`,
          detail: `${paymentMethod} · ${paymentConcept}${
            newBalanceDue > 0
              ? ` · Saldo restante: $${newBalanceDue.toLocaleString('es-AR')}`
              : ' · Saldado 100%'
          }`,
          actor,
          publicVisible: true,
          timestamp: nowIso,
        }),
      ];

      const updatedFinancials = {
        ...currentFin,
        paidAmount: newPaidAmount,
        balanceDue: newBalanceDue,
        pendingAmount: newBalanceDue,
        paymentsHistory: updatedHistory,
      };

      await updateDoc(doc(db, 'experience_reservations', selectedResForPayment.id), {
        estado: newStatus,
        status: newStatus,
        operationalStatus: nextOpStatus,
        paidAmount: newPaidAmount,
        expiresAt: newStatus === 'Confirmada' ? null : selectedResForPayment.expiresAt || null,
        financials: updatedFinancials,
        timeline: nextTimeline,
        updatedAt: nowIso,
      });

      // Sincronizar proyección pública /mi-reserva
      await setDoc(
        doc(db, 'experience_reservation_status', selectedResForPayment.reservationCode),
        buildPublicReservationProjection({
          ...selectedResForPayment,
          estado: newStatus,
          operationalStatus: nextOpStatus,
          financials: updatedFinancials,
          timeline: nextTimeline,
          expiresAt: newStatus === 'Confirmada' ? null : selectedResForPayment.expiresAt || null,
        }),
        { merge: true }
      ).catch(() => {});

      // Registrar movimiento de caja
      await addDoc(collection(db, 'cash_movements'), {
        branchId: selectedResForPayment.branchId || '3',
        branchName: selectedResForPayment.branchName || 'Base Tucumán / NOA',
        type: 'Ingreso',
        category:
          selectedResForPayment.businessUnit === 'lunaviajera'
            ? 'Cobro Luna Viajera (Manual)'
            : 'Cobro TravelApp Experience (Manual)',
        description: `${paymentConcept} — ${selectedResForPayment.reservationCode} (${selectedResForPayment.tourTitle})`,
        amount: Number(paymentAmount),
        currency: currentFin.currency,
        method: paymentMethod,
        fileNumber: selectedResForPayment.reservationCode,
        actor,
        registeredAt: nowIso,
        timestamp: Date.now(),
      }).catch(() => {});

      // Sync contracted_trips
      await updateDoc(
        doc(db, 'contracted_trips', `trip_${selectedResForPayment.reservationCode}`),
        {
          'payment.paidAmount': newPaidAmount,
          'payment.balanceDue': newBalanceDue,
          status: newStatus === 'Confirmada' ? 'confirmed' : 'deposit_paid',
        }
      ).catch(() => {});

      setSelectedResForPayment(null);
      setPaymentAmount(0);
    } catch (err: any) {
      console.error('Error registering payment:', err);
      alert(`Error al registrar cobro: ${err.message}`);
    } finally {
      setProcessingPayment(false);
    }
  };

  // Action: Registrar Pago a Operador / Proveedor
  const handleRegisterOperatorPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeadlineForPay || operatorPaymentAmount <= 0) return;

    setSavingOperatorPayment(true);
    try {
      const isFull = operatorPaymentAmount >= selectedDeadlineForPay.amountToPay;
      const newStatus = isFull ? 'Pagado' : 'Señado';

      await updateDoc(doc(db, 'supplier_deadlines', selectedDeadlineForPay.id), {
        status: newStatus,
        paidAmount: operatorPaymentAmount,
        paymentMethod: operatorPaymentMethod,
        operatorReceiptRef,
        paidAt: new Date().toISOString(),
      });

      const res = reservations.find((r) => r.id === selectedDeadlineForPay.reservationId);
      if (res && res.independentServices && res.independentServices.length > 0) {
        const updatedServices = res.independentServices.map((s) => {
          if (s.id === selectedDeadlineForPay.serviceId) {
            return {
              ...s,
              paymentStatus: newStatus,
              paidAmountToOperator: operatorPaymentAmount,
              paymentReceiptNotes: `Liquidado vía ${operatorPaymentMethod} - Comprobante: ${operatorReceiptRef}`,
            };
          }
          return s;
        });
        await updateDoc(doc(db, 'experience_reservations', res.id), {
          independentServices: updatedServices,
        });
      }

      setSelectedDeadlineForPay(null);
      setOperatorPaymentAmount(0);
      setOperatorReceiptRef('');
    } catch (err: any) {
      console.error('Error saving operator payment:', err);
      alert(`Error al registrar pago al operador: ${err.message}`);
    } finally {
      setSavingOperatorPayment(false);
    }
  };

  // Action: Delete Reservation
  const handleDeleteReservation = async (res: NormalizedReservation) => {
    if (
      confirm(
        `¿Estás seguro de eliminar permanentemente la reserva ${res.reservationCode}? Recomendamos usar "Cancelar" dentro del expediente para conservar la trazabilidad.`
      )
    ) {
      try {
        await deleteDoc(doc(db, 'experience_reservations', res.id));
        await deleteDoc(doc(db, 'experience_reservation_status', res.reservationCode)).catch(
          () => {}
        );
      } catch (err) {
        console.error('Error deleting reservation:', err);
      }
    }
  };

  // Action: Prorrogar Plazo TTL
  const handleExtendTTL = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResForExtend) return;
    setExtending(true);
    try {
      const nowIso = new Date().toISOString();
      const actor = auth.currentUser?.email || 'Operador Concorde 360';
      const currentExpiry = selectedResForExtend.expiresAt
        ? new Date(selectedResForExtend.expiresAt)
        : new Date();
      const baseTime = currentExpiry.getTime() > Date.now() ? currentExpiry.getTime() : Date.now();
      const newExpiry = new Date(baseTime + extendedHours * 60 * 60 * 1000).toISOString();
      const nextEstado =
        selectedResForExtend.estado === 'Cancelada'
          ? 'Presupuestada'
          : selectedResForExtend.estado;
      const nextOp =
        selectedResForExtend.operationalStatus === 'cancelada'
          ? 'pendiente_pago'
          : selectedResForExtend.operationalStatus;

      const nextTimeline = [
        ...selectedResForExtend.timeline,
        createTimelineEvent({
          type: 'ttl_extended',
          title: `Plazo Time-to-Pay prorrogado (+${extendedHours} hs)`,
          detail: `Nuevo vencimiento: ${new Date(newExpiry).toLocaleString('es-AR')}`,
          actor,
          publicVisible: true,
          timestamp: nowIso,
        }),
      ];

      await updateDoc(doc(db, 'experience_reservations', selectedResForExtend.id), {
        expiresAt: newExpiry,
        timeToPayDeadline: newExpiry,
        estado: nextEstado,
        operationalStatus: nextOp,
        timeline: nextTimeline,
        updatedAt: nowIso,
      });

      await setDoc(
        doc(db, 'experience_reservation_status', selectedResForExtend.reservationCode),
        buildPublicReservationProjection({
          ...selectedResForExtend,
          expiresAt: newExpiry,
          estado: nextEstado,
          operationalStatus: nextOp,
          timeline: nextTimeline,
        }),
        { merge: true }
      ).catch(() => {});

      setSelectedResForExtend(null);
    } catch (err: any) {
      console.error('Error extending TTL:', err);
      alert(`Error al prorrogar plazo: ${err.message}`);
    } finally {
      setExtending(false);
    }
  };

  // Helper Supplier Deadlines Urgency
  const getSupplierDeadlineUrgency = (deadlineDateStr: string, status: string) => {
    if (status === 'Pagado') {
      return {
        isUrgent: false,
        label: 'Liquidado',
        badgeClass: 'bg-emerald-100 text-emerald-800',
      };
    }
    const now = new Date().setHours(0, 0, 0, 0);
    const deadline = new Date(deadlineDateStr).setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        isUrgent: true,
        label: `Vencido (${Math.abs(diffDays)}d)`,
        badgeClass: 'bg-red-100 text-red-800 font-black animate-pulse',
      };
    }
    if (diffDays === 0) {
      return {
        isUrgent: true,
        label: 'Vence Hoy',
        badgeClass: 'bg-red-100 text-red-800 font-black animate-pulse',
      };
    }
    if (diffDays === 1) {
      return {
        isUrgent: true,
        label: 'Vence Mañana',
        badgeClass: 'bg-amber-100 text-amber-800 font-bold',
      };
    }
    if (diffDays <= 7) {
      return {
        isUrgent: false,
        label: `En ${diffDays} días`,
        badgeClass: 'bg-amber-50 text-amber-700',
      };
    }
    return {
      isUrgent: false,
      label: `${diffDays} días`,
      badgeClass: 'bg-blue-50 text-blue-700',
    };
  };

  const appOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://experience.travelapp.ar';

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 space-y-6">
      {/* HEADER SUPERIOR */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/experiences"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition shadow-sm"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800 uppercase tracking-wider">
                Centro de Operaciones &amp; Trazabilidad
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight flex items-center gap-2 mt-1">
              <Ticket className="h-8 w-8 text-emerald-600" />
              Reservas, Logística &amp; Hoja de Ruta
            </h1>
          </div>
        </div>

        {/* Acciones Superiores */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/mi-reserva"
            target="_blank"
            className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition shadow-sm flex items-center gap-1.5"
          >
            <QrCode className="h-4 w-4 text-sky-600" />
            Portal /mi-reserva
            <ExternalLink className="h-3 w-3 opacity-60" />
          </Link>

          <Link
            href="/experiences/hotel-reception"
            className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition shadow-sm flex items-center gap-1.5"
          >
            <Building2 className="h-4 w-4 text-rose-500" />
            Portal Hoteles B2B
          </Link>

          <Link
            href="/experiences/reservations/new"
            className="px-5 py-2.5 bg-tech-blue text-white rounded-xl text-xs font-black hover:bg-blue-700 transition shadow-md shadow-tech-blue/20 flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Nueva Reserva Asistida
          </Link>
        </div>
      </div>

      {/* SELECTOR DE VISTA PRINCIPAL (3 VISTAS OPERATIVAS) */}
      <div className="flex flex-wrap bg-white p-2 rounded-2xl border border-slate-200 shadow-sm text-xs font-bold gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setViewMode('reservations')}
          className={`flex items-center gap-2 py-2.5 px-5 rounded-xl transition cursor-pointer ${
            viewMode === 'reservations'
              ? 'bg-tech-blue text-white shadow-md shadow-tech-blue/20'
              : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          <Ticket className="h-4 w-4" /> Expedientes &amp; Trazabilidad
          <span
            className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${
              viewMode === 'reservations'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {reservations.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('daily_dispatch')}
          className={`flex items-center gap-2 py-2.5 px-5 rounded-xl transition cursor-pointer ${
            viewMode === 'daily_dispatch'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="h-4 w-4" /> Hoja de Ruta &amp; Salidas Diarias
          <span
            className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${
              viewMode === 'daily_dispatch'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {reservations.filter((r) => r.isReceptiveExcursion && r.estado !== 'Cancelada').length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('supplier_deadlines')}
          className={`flex items-center gap-2 py-2.5 px-5 rounded-xl transition cursor-pointer ${
            viewMode === 'supplier_deadlines'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'text-slate-500 hover:bg-slate-50'
          }`}
        >
          <Clock className="h-4 w-4" /> Agenda Vencimientos Proveedores
          {urgentDeadlinesCount > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-red-500 text-white animate-pulse">
              {urgentDeadlinesCount} urgentes
            </span>
          )}
        </button>
      </div>

      {/* =====================================================================
          VISTA 1: EXPEDIENTES & TRAZABILIDAD OPERATIVA
          ===================================================================== */}
      {viewMode === 'reservations' && (
        <div className="space-y-5">
          {/* FILTRO DE UNIDADES DE NEGOCIO */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all' as const, label: 'Todas las Unidades', count: reservations.length },
              {
                id: 'experience_b2b' as const,
                label: 'TravelApp Experience (Web + Hoteles B2B)',
                count: reservations.filter((r) => r.businessUnit === 'experience_b2b').length,
              },
              {
                id: 'lunaviajera' as const,
                label: 'Luna Viajera (NOA B2C)',
                count: reservations.filter((r) => r.businessUnit === 'lunaviajera').length,
              },
              {
                id: 'travelapp' as const,
                label: 'TravelApp Emisivo (OTA)',
                count: reservations.filter((r) => r.businessUnit === 'travelapp').length,
              },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setUnitFilter(pill.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  unitFilter === pill.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5 opacity-70" />
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    unitFilter === pill.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            ))}
          </div>

          {/* KPIS FINANCIEROS + OPERATIVOS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-slate-400 text-xs font-bold mb-2">
                <span>RESERVAS &amp; PASAJEROS</span>
                <Ticket className="h-5 w-5 text-tech-blue" />
              </div>
              <div className="text-2xl font-black text-slate-800">{totalReservations}</div>
              <p className="text-xs text-slate-500 mt-1 font-medium">
                {totalPax} pasajeros activos · {pipelineCounts.confirmada_sin_logistica} por coordinar
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-emerald-600 text-xs font-bold mb-2">
                <span>RECAUDADO (ARS)</span>
                <DollarSign className="h-5 w-5 text-emerald-500" />
              </div>
              <div className="text-2xl font-black text-emerald-700">
                ${totalArsPaid.toLocaleString('es-AR')}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Saldo por cobrar: ${totalPendingArs.toLocaleString('es-AR')}
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-blue-600 text-xs font-bold mb-2">
                <span>RECAUDADO (USD)</span>
                <DollarSign className="h-5 w-5 text-blue-500" />
              </div>
              <div className="text-2xl font-black text-blue-700">
                U$D {totalUsdPaid.toLocaleString('es-AR')}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Saldo por cobrar: U$D {totalPendingUsd.toLocaleString('es-AR')}
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-indigo-600 text-xs font-bold mb-2">
                <span>AVANCE OPERATIVO</span>
                <Bus className="h-5 w-5 text-indigo-500" />
              </div>
              <div className="text-xs font-bold text-slate-700 space-y-1 mt-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Por Coordinar Logística:</span>
                  <span className="text-sky-700 font-black">
                    {pipelineCounts.confirmada_sin_logistica}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Listas / Voucher Enviado:</span>
                  <span className="text-indigo-700 font-black">
                    {pipelineCounts.logistica_asignada + pipelineCounts.voucher_enviado}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">En Curso / Finalizadas:</span>
                  <span className="text-emerald-700 font-black">
                    {pipelineCounts.en_curso + pipelineCounts.finalizada}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* PIPELINE OPERATIVO CLICKEABLE (TRAZABILIDAD VISUAL) */}
          <div className="bg-white rounded-3xl border border-slate-200 p-3.5 shadow-sm">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Pipeline Operativo (clic para filtrar por etapa)
              </span>
              {opStageFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setOpStageFilter('all')}
                  className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
                >
                  Mostrar todas las etapas
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {PIPELINE_STAGES.map((stage) => {
                const meta = OPERATIONAL_STATUS_META[stage];
                const count = pipelineCounts[stage] || 0;
                const active = opStageFilter === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setOpStageFilter(active ? 'all' : stage)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-slate-50/80 border-slate-200 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                      <span
                        className={`text-lg font-black ${active ? 'text-white' : 'text-slate-900'}`}
                      >
                        {count}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-extrabold block mt-1 ${
                        active ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* BARRA DE BÚSQUEDA Y FILTROS */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por código, pasajero, WhatsApp, excursión, hotel pick-up o aliado..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-tech-blue/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={departureDateFilter}
                onChange={(e) => setDepartureDateFilter(e.target.value)}
                title="Filtrar por fecha de salida"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700"
              />
              {departureDateFilter && (
                <button
                  type="button"
                  onClick={() => setDepartureDateFilter('')}
                  className="px-2.5 py-2 text-xs rounded-xl bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  ✕ Fecha
                </button>
              )}

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700"
              >
                <option value="all">Estado Comercial: Todos</option>
                <option value="Confirmada">Confirmadas (Pagadas)</option>
                <option value="Señada">Señadas (Con Saldo)</option>
                <option value="Presupuestada">Pendiente Pago (TTL)</option>
                <option value="Cancelada">Canceladas</option>
              </select>

              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700"
              >
                <option value="all">Moneda: Todas</option>
                <option value="ARS">ARS ($)</option>
                <option value="USD">USD (U$D)</option>
              </select>
            </div>
          </div>

          {/* TABLA PRINCIPAL DE RESERVAS CON TRAZABILIDAD OPERATIVA */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-4">Expediente / Canal</th>
                    <th className="p-4">Titular &amp; Contacto</th>
                    <th className="p-4">Excursión &amp; Salida</th>
                    <th className="p-4">Pick-up &amp; Logística</th>
                    <th className="p-4 text-center">Pax / Check-in</th>
                    <th className="p-4 text-right">Cobrado / Saldo</th>
                    <th className="p-4 text-center">Etapa Operativa</th>
                    <th className="p-4 text-center">Gestión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-slate-400">
                        Cargando reservas y trazabilidad en tiempo real...
                      </td>
                    </tr>
                  ) : filteredReservations.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-slate-400">
                        <Ticket className="h-10 w-10 mx-auto mb-2 opacity-40" />
                        No se encontraron reservas con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    filteredReservations.map((res) => {
                      const fin = res.financials;
                      const unitMeta = BUSINESS_UNIT_META[res.businessUnit];
                      const opMeta = OPERATIONAL_STATUS_META[res.operationalStatus];
                      const isPaid = res.estado === 'Confirmada';
                      const isCancel = res.estado === 'Cancelada';

                      return (
                        <tr
                          key={res.id}
                          className="hover:bg-slate-50/80 transition cursor-pointer"
                          onClick={() => setActiveDetailId(res.id)}
                        >
                          <td className="p-4">
                            <span className="font-black text-slate-900 font-mono block">
                              {res.reservationCode}
                            </span>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${unitMeta.badgeClass}`}
                              >
                                {unitMeta.shortLabel}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {CHANNEL_LABELS[res.channel]}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              Creada: {new Date(res.createdAt).toLocaleDateString('es-AR')}
                            </span>
                          </td>

                          <td className="p-4">
                            <span className="font-bold text-slate-900 block">
                              {res.nombrePasajero}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono block">
                              {res.telefonoPasajero || 'Sin WhatsApp'}
                            </span>
                            {res.commercial.partnerName && (
                              <span className="text-[10px] text-rose-700 font-bold block mt-0.5">
                                🏨 {res.commercial.partnerName}
                              </span>
                            )}
                          </td>

                          <td className="p-4">
                            <span className="font-bold text-slate-900 block line-clamp-1">
                              {res.tourTitle}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 mt-0.5">
                              <Calendar className="h-3 w-3" />
                              {res.departureDate || 'Fecha a coordinar'}
                            </span>
                            {!res.isReceptiveExcursion && res.roomCategory && (
                              <span className="ml-2 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded capitalize font-bold">
                                Hab. {res.roomCategory}
                              </span>
                            )}
                          </td>

                          <td className="p-4 max-w-[210px]">
                            <span className="text-[11px] font-semibold text-slate-800 flex items-center gap-1 truncate">
                              <MapPin className="h-3 w-3 text-rose-500 shrink-0" />
                              <span className="truncate">{res.logistics.pickupOrigin}</span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                              {res.logistics.confirmedPickupTime ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-black">
                                  ⏰ {res.logistics.confirmedPickupTime}
                                </span>
                              ) : (
                                <span className="text-amber-600 font-semibold">Hora sin asignar</span>
                              )}
                              {res.logistics.coordinatorName && (
                                <span className="text-indigo-700 font-bold inline-flex items-center gap-0.5 truncate">
                                  <UserCheck className="h-3 w-3" /> {res.logistics.coordinatorName}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="p-4 text-center">
                            <span className="inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-full bg-slate-100 font-black text-slate-800 text-xs">
                              {res.cantidadPersonas}
                            </span>
                            <span
                              className={`block text-[10px] font-bold mt-0.5 ${
                                res.voucher.boardedCount >= res.cantidadPersonas
                                  ? 'text-emerald-600'
                                  : res.voucher.boardedCount > 0
                                  ? 'text-amber-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {res.voucher.boardedCount}/{res.cantidadPersonas} bordo
                            </span>
                          </td>

                          <td className="p-4 text-right whitespace-nowrap">
                            <span className="font-black text-slate-900 block">
                              ${fin.totalPrice.toLocaleString('es-AR')} {fin.currency}
                            </span>
                            <span className="text-[11px] font-bold text-emerald-600 block">
                              Pagado: ${fin.paidAmount.toLocaleString('es-AR')}
                            </span>
                            {fin.balanceDue > 0 && !isCancel ? (
                              <span className="text-[10px] font-black text-amber-600">
                                Saldo: ${fin.balanceDue.toLocaleString('es-AR')}
                              </span>
                            ) : !isCancel ? (
                              <span className="text-[10px] font-black text-emerald-600">
                                ✓ Saldado
                              </span>
                            ) : null}
                          </td>

                          <td className="p-4 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${opMeta.badgeClass}`}
                              >
                                {opMeta.shortLabel}
                              </span>
                              <span className="text-[10px] font-bold text-slate-500">
                                {res.estado}
                              </span>
                              {!isPaid && !isCancel && res.expiresAt && (() => {
                                const ttl = getTimeRemainingInfo(res.expiresAt);
                                if (!ttl) return null;
                                return (
                                  <span
                                    className={`px-2 py-0.5 rounded text-[9px] font-bold border ${ttl.urgencyClass}`}
                                  >
                                    {ttl.label}
                                  </span>
                                );
                              })()}
                            </div>
                          </td>

                          <td
                            className="p-4 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setActiveDetailId(res.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-black inline-flex items-center gap-1 transition cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Gestionar
                              </button>

                              {fin.balanceDue > 0 && !isCancel && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenMpPayment(res)}
                                    title="Cobrar con Mercado Pago (Link + QR)"
                                    className="p-1.5 rounded-lg bg-sky-100 text-sky-800 hover:bg-sky-200 transition cursor-pointer"
                                  >
                                    <CreditCard className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedResForPayment(res);
                                      setPaymentAmount(fin.balanceDue);
                                    }}
                                    title="Registrar Cobro Manual"
                                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                                  >
                                    <DollarSign className="h-4 w-4" />
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setSelectedResForVoucher(res)}
                                title="Vista rápida Voucher"
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                              >
                                <FileText className="h-4 w-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteReservation(res)}
                                title="Eliminar Reserva"
                                className="p-1.5 rounded-lg text-red-400 hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VISTA 2: HOJA DE RUTA & PLANILLA DE SALIDAS DIARIAS
          ===================================================================== */}
      {viewMode === 'daily_dispatch' && (
        <DailyDispatchBoard
          reservations={reservations}
          onSelectReservation={(res) => setActiveDetailId(res.id)}
        />
      )}

      {/* =====================================================================
          VISTA 3: AGENDA DE VENCIMIENTOS A PROVEEDORES (PAYABLES)
          ===================================================================== */}
      {viewMode === 'supplier_deadlines' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-purple-600 text-xs font-bold mb-2">
                <span>ADEUDADO A OPERADORES (USD)</span>
                <DollarSign className="h-5 w-5 text-purple-500" />
              </div>
              <div className="text-2xl font-black text-purple-800">
                U$D {totalSuppliersPayableUsd.toLocaleString()}
              </div>
              <p className="text-xs text-slate-500 mt-1">Liquidaciones pendientes en dólares</p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-emerald-600 text-xs font-bold mb-2">
                <span>ADEUDADO A OPERADORES (ARS)</span>
                <DollarSign className="h-5 w-5 text-emerald-500" />
              </div>
              <div className="text-2xl font-black text-emerald-800">
                ${totalSuppliersPayableArs.toLocaleString()}
              </div>
              <p className="text-xs text-slate-500 mt-1">Liquidaciones terrestres en pesos</p>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between text-amber-600 text-xs font-bold mb-2">
                <span>VENCIMIENTOS INMINENTES (&le; 24hs)</span>
                <Clock className="h-5 w-5 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-amber-800">
                {urgentDeadlinesCount} pagos
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Riesgo de caída de bloqueo con operador
              </p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="font-extrabold text-sm text-slate-800">
                  Cronograma de Liquidaciones y Pagos a Operadores
                </h3>
                <p className="text-xs text-slate-400">
                  Controlá los plazos para no perder las reservas mayoristas ni servicios receptivos.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-4">Operador / Localizador</th>
                    <th className="p-4">Rubro &amp; Servicio</th>
                    <th className="p-4">Expediente / Pasajero</th>
                    <th className="p-4 text-right">Importe a Transferir</th>
                    <th className="p-4 text-center">Fecha Límite</th>
                    <th className="p-4 text-center">Estado</th>
                    <th className="p-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {supplierDeadlines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-12 text-center text-slate-400">
                        <Clock className="h-10 w-10 mx-auto mb-2 opacity-40" />
                        No hay vencimientos de proveedores registrados.
                      </td>
                    </tr>
                  ) : (
                    supplierDeadlines.map((item) => {
                      const urgency = getSupplierDeadlineUrgency(item.deadlineDate, item.status);
                      const isPaid = item.status === 'Pagado';

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition">
                          <td className="p-4">
                            <span className="font-bold text-slate-900 block">
                              {item.providerName}
                            </span>
                            <span className="font-mono text-[10px] text-purple-700 font-bold">
                              PNR/LOC: {item.bookingLocator}
                            </span>
                          </td>

                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] inline-block mb-0.5">
                              {item.category}
                            </span>
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {item.description || 'Servicio independiente'}
                            </p>
                          </td>

                          <td className="p-4">
                            <span className="font-bold text-slate-800 block">
                              {item.passengerName}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {item.reservationCode}
                            </span>
                          </td>

                          <td className="p-4 text-right">
                            <span className="font-black text-sm text-slate-900 block">
                              ${item.amountToPay?.toLocaleString()} {item.currency}
                            </span>
                          </td>

                          <td className="p-4 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className="font-bold text-slate-700">{item.deadlineDate}</span>
                              <span className={`px-2 py-0.5 rounded text-[9px] ${urgency.badgeClass}`}>
                                {urgency.label}
                              </span>
                            </div>
                          </td>

                          <td className="p-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                isPaid
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>

                          <td className="p-4 text-center">
                            {!isPaid && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDeadlineForPay(item);
                                  setOperatorPaymentAmount(item.amountToPay);
                                }}
                                className="px-3 py-1.5 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 transition shadow-sm"
                              >
                                Liquidar Pago
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SLIDE-OVER: EXPEDIENTE OPERATIVO 360° & TRAZABILIDAD
          ===================================================================== */}
      {activeDetailReservation && (
        <ReservationDetailDrawer
          reservation={activeDetailReservation}
          coordinators={coordinators}
          providers={providers}
          onClose={() => setActiveDetailId(null)}
          onOpenMercadoPago={(r) => handleOpenMpPayment(r)}
          onOpenManualPayment={(r) => {
            setSelectedResForPayment(r);
            setPaymentAmount(r.financials.balanceDue);
          }}
          onOpenExtendTTL={(r) => {
            setSelectedResForExtend(r);
            setExtendedHours(24);
          }}
        />
      )}

      {/* MODAL MERCADO PAGO: COBRO CON LINK + QR */}
      {selectedResForMp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-sky-100 text-sky-700">
                  <CreditCard className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-slate-800">
                    Cobro Inmediato con Mercado Pago
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Checkout Pro · Conciliación automática con trazabilidad
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResForMp(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-sky-50/70 p-3.5 rounded-2xl text-xs space-y-1.5 border border-sky-200">
              <div className="flex justify-between">
                <span className="text-sky-900 font-medium">Reserva:</span>
                <span className="font-bold font-mono text-sky-950">
                  {selectedResForMp.reservationCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sky-900 font-medium">Pasajero Titular:</span>
                <span className="font-bold text-sky-950">{selectedResForMp.nombrePasajero}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-sky-200/80">
                <span className="text-sky-900 font-bold">Importe a Cobrar:</span>
                <span className="font-black text-sky-900 text-base">
                  ${mpAmount.toLocaleString('es-AR')} {selectedResForMp.financials.currency}
                </span>
              </div>
            </div>

            {mpLoading ? (
              <div className="py-8 text-center space-y-2">
                <RefreshCw className="h-8 w-8 text-sky-500 animate-spin mx-auto" />
                <p className="text-xs font-bold text-slate-600">
                  Generando preferencia de pago en Mercado Pago...
                </p>
              </div>
            ) : mpCheckoutUrl ? (
              <div className="space-y-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center flex flex-col items-center">
                  <div className="bg-white p-3 rounded-2xl shadow-inner border border-slate-200 inline-block mb-2">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        mpCheckoutUrl
                      )}`}
                      alt="Código QR Mercado Pago"
                      className="w-40 h-40 object-contain mx-auto rounded-lg"
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-600 block">
                    Escaneá para abrir el Checkout Oficial de Mercado Pago
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600">
                    Enlace Oficial de Mercado Pago:
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={mpCheckoutUrl}
                      className="flex-1 p-2 bg-slate-100 rounded-xl border border-slate-200 text-xs font-mono text-slate-700 truncate"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(mpCheckoutUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2500);
                      }}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
                    >
                      {copiedLink ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedLink ? '¡Copiado!' : 'Copiar'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={`https://wa.me/${selectedResForMp.telefonoPasajero.replace(
                      /[^0-9]/g,
                      ''
                    )}?text=${encodeURIComponent(
                      `¡Hola ${selectedResForMp.nombrePasajero}! Te compartimos el enlace oficial de Mercado Pago para tu reserva ${selectedResForMp.reservationCode} (${selectedResForMp.tourTitle}):\n\n${mpCheckoutUrl}\n\nAl acreditarse recibirás tu confirmación automática.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                  >
                    <Smartphone className="h-4 w-4" />
                    Enviar por WhatsApp
                  </a>
                  <a
                    href={mpCheckoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2.5 bg-[#009EE3] hover:bg-[#0087c4] text-white rounded-xl text-xs font-bold transition shadow-sm"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Abrir Mercado Pago
                  </a>
                </div>
              </div>
            ) : null}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setSelectedResForMp(null)}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
              >
                Cerrar Ventana
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTRAR COBRO MANUAL AL PASAJERO */}
      {selectedResForPayment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-emerald-600" />
                Registrar Cobro de Saldo al Pasajero
              </h3>
              <button
                type="button"
                onClick={() => setSelectedResForPayment(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl text-xs space-y-1 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Reserva:</span>
                <span className="font-bold font-mono text-slate-800">
                  {selectedResForPayment.reservationCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pasajero:</span>
                <span className="font-bold text-slate-800">
                  {selectedResForPayment.nombrePasajero}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500">Saldo Pendiente:</span>
                <span className="font-black text-amber-600">
                  ${selectedResForPayment.financials.balanceDue.toLocaleString('es-AR')}{' '}
                  {selectedResForPayment.financials.currency}
                </span>
              </div>
            </div>

            <form onSubmit={handleRegisterPayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  Monto a Cobrar ({selectedResForPayment.financials.currency})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={selectedResForPayment.financials.balanceDue}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-black text-emerald-700 text-base"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Medio de Pago</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-2 rounded-xl border border-slate-200 font-bold"
                >
                  <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                  <option value="Efectivo al Guía / Pick-up">Efectivo al Guía / Pick-up</option>
                  <option value="Efectivo en Mostrador / Hotel">Efectivo en Mostrador / Hotel</option>
                  <option value="Tarjeta de Débito / Crédito">Tarjeta de Débito / Crédito</option>
                  <option value="Mercado Pago (QR / Posnet)">Mercado Pago (QR / Posnet)</option>
                  <option value="Dólares Billete">Dólares Billete</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Concepto / Comprobante</label>
                <input
                  type="text"
                  value={paymentConcept}
                  onChange={(e) => setPaymentConcept(e.target.value)}
                  className="w-full p-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedResForPayment(null)}
                  className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={processingPayment}
                  className="flex-1 py-2 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition shadow-sm"
                >
                  {processingPayment ? 'Guardando...' : 'Confirmar Cobro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTRAR PAGO A OPERADOR / PROVEEDOR (PAYABLES) */}
      {selectedDeadlineForPay && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-purple-600" />
                Registrar Pago / Liquidación a Operador
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDeadlineForPay(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-purple-50 p-3.5 rounded-2xl text-xs space-y-1 border border-purple-100">
              <div className="flex justify-between">
                <span className="text-purple-700">Operador:</span>
                <span className="font-bold text-purple-950">
                  {selectedDeadlineForPay.providerName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-purple-700">Localizador / PNR:</span>
                <span className="font-mono font-bold text-purple-950">
                  {selectedDeadlineForPay.bookingLocator}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-purple-700">Pasajero / Expediente:</span>
                <span className="font-bold text-purple-950">
                  {selectedDeadlineForPay.passengerName} ({selectedDeadlineForPay.reservationCode})
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-purple-200">
                <span className="text-purple-700">Importe Liquidado:</span>
                <span className="font-black text-purple-950">
                  ${selectedDeadlineForPay.amountToPay} {selectedDeadlineForPay.currency}
                </span>
              </div>
            </div>

            <form onSubmit={handleRegisterOperatorPayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  Monto Transferido al Operador ({selectedDeadlineForPay.currency})
                </label>
                <input
                  type="number"
                  required
                  value={operatorPaymentAmount}
                  onChange={(e) => setOperatorPaymentAmount(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-black text-purple-700 text-base"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">Medio de Pago</label>
                <select
                  value={operatorPaymentMethod}
                  onChange={(e) => setOperatorPaymentMethod(e.target.value)}
                  className="w-full p-2 rounded-xl border border-slate-200 font-bold"
                >
                  <option value="Transferencia Bancaria">Transferencia Bancaria</option>
                  <option value="Tarjeta Corporativa">Tarjeta Corporativa</option>
                  <option value="Dólares Billete">Dólares Billete</option>
                  <option value="Cuenta Corriente Operador">Cuenta Corriente Operador</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  N° de Operación / Comprobante / OP
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Transf. 992014 Banco Galicia"
                  value={operatorReceiptRef}
                  onChange={(e) => setOperatorReceiptRef(e.target.value)}
                  className="w-full p-2 rounded-xl border border-slate-200 font-medium"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDeadlineForPay(null)}
                  className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingOperatorPayment}
                  className="flex-1 py-2 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 transition shadow-sm"
                >
                  {savingOperatorPayment ? 'Guardando...' : 'Confirmar Liquidación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: VER VOUCHER & MANIFIESTO RÁPIDO */}
      {selectedResForVoucher && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 md:p-8 max-w-2xl w-full shadow-2xl border border-slate-100 space-y-6 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-start border-b border-slate-100 pb-4">
              <div>
                <span className="rounded-full bg-tech-blue/10 px-3 py-0.5 text-xs font-bold text-tech-blue uppercase tracking-wider">
                  Voucher Oficial de Servicio
                </span>
                <h3 className="text-xl font-black text-slate-800 mt-1">
                  {selectedResForVoucher.tourTitle}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  Reserva: {selectedResForVoucher.reservationCode} · Salida:{' '}
                  {selectedResForVoucher.departureDate || 'A coordinar'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResForVoucher(null)}
                className="text-slate-400 hover:text-slate-600 text-base font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Titular &amp; Pick-up
                </span>
                <div className="font-extrabold text-slate-800 text-sm">
                  {selectedResForVoucher.nombrePasajero}
                </div>
                <div className="text-slate-500">
                  WhatsApp: {selectedResForVoucher.telefonoPasajero || 'No informado'}
                </div>
                <div className="text-slate-500">
                  Pick-up: <strong>{selectedResForVoucher.logistics.pickupOrigin}</strong>
                </div>
                <div className="text-emerald-700 font-bold">
                  Hora retiro:{' '}
                  {selectedResForVoucher.logistics.confirmedPickupTime || 'A confirmar'}
                </div>
                {selectedResForVoucher.logistics.coordinatorName && (
                  <div className="text-indigo-700 font-bold">
                    Guía: {selectedResForVoucher.logistics.coordinatorName}
                  </div>
                )}
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Estado Financiero
                </span>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Contratado:</span>
                  <span className="font-bold">
                    ${selectedResForVoucher.financials.totalPrice.toLocaleString('es-AR')}{' '}
                    {selectedResForVoucher.financials.currency}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Abonado:</span>
                  <span className="font-black text-emerald-600">
                    ${selectedResForVoucher.financials.paidAmount.toLocaleString('es-AR')}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="text-slate-500">Saldo Pendiente:</span>
                  <span className="font-black text-amber-700">
                    ${selectedResForVoucher.financials.balanceDue.toLocaleString('es-AR')}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-purple-600" />
                Manifiesto de Pasajeros ({selectedResForVoucher.passengersList.length} Pax)
              </h4>
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">Nombre y Apellido</th>
                      <th className="p-3">DNI / Pasaporte</th>
                      <th className="p-3">Check-in</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedResForVoucher.passengersList.map((pax, idx) => (
                      <tr key={idx}>
                        <td className="p-3 text-slate-400 font-bold">{idx + 1}</td>
                        <td className="p-3 font-bold text-slate-800">{pax.fullName}</td>
                        <td className="p-3 text-slate-600 font-mono">{pax.dni || '-'}</td>
                        <td className="p-3">
                          {pax.checkedIn ? (
                            <span className="text-emerald-700 font-black">✓ A Bordo</span>
                          ) : (
                            <span className="text-slate-400">Pendiente</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100 flex items-center justify-between gap-3">
              <div className="text-xs text-emerald-900">
                <span className="font-bold block">QR de Embarque &amp; Seguimiento en Vivo:</span>
                El pasajero puede escanear este QR para ver su horario confirmado de pick-up y estado.
              </div>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${encodeURIComponent(
                  buildTrackingUrl(
                    appOrigin,
                    selectedResForVoucher.reservationCode,
                    selectedResForVoucher.trackingToken
                  )
                )}`}
                alt="QR Voucher"
                className="h-20 w-20 rounded-lg bg-white p-1 border border-emerald-200 shrink-0"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <a
                href={buildTrackingUrl(
                  appOrigin,
                  selectedResForVoucher.reservationCode,
                  selectedResForVoucher.trackingToken
                )}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-sky-600 text-white rounded-xl text-xs font-bold hover:bg-sky-700 transition flex items-center gap-1.5"
              >
                <ExternalLink className="h-4 w-4" /> Abrir Portal Pasajero
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition flex items-center gap-1.5"
              >
                <Printer className="h-4 w-4" /> Imprimir Voucher
              </button>
              <button
                type="button"
                onClick={() => setSelectedResForVoucher(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-200"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: PRORROGAR PLAZO TIME-TO-PAY */}
      {selectedResForExtend && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Clock className="h-5 w-5 text-amber-600" />
                Prorrogar Plazo de Pago (Time-to-Pay)
              </h3>
              <button
                type="button"
                onClick={() => setSelectedResForExtend(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-amber-50/70 p-3.5 rounded-2xl text-xs space-y-1 border border-amber-200">
              <div className="flex justify-between">
                <span className="text-amber-800 font-medium">Reserva:</span>
                <span className="font-bold font-mono text-amber-900">
                  {selectedResForExtend.reservationCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-800 font-medium">Titular:</span>
                <span className="font-bold text-amber-900">
                  {selectedResForExtend.nombrePasajero}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-amber-200">
                <span className="text-amber-800 font-medium">Vencimiento Actual:</span>
                <span className="font-black text-amber-900">
                  {selectedResForExtend.expiresAt
                    ? new Date(selectedResForExtend.expiresAt).toLocaleString('es-AR')
                    : 'Sin plazo fijado'}
                </span>
              </div>
            </div>

            <form onSubmit={handleExtendTTL} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1.5">
                  Seleccioná las horas a prorrogar:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[12, 24, 48].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setExtendedHours(h)}
                      className={`p-2.5 rounded-xl border font-bold transition text-center ${
                        extendedHours === h
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      +{h} Horas
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  O especificá horas personalizadas:
                </label>
                <input
                  type="number"
                  min="1"
                  max="168"
                  value={extendedHours}
                  onChange={(e) => setExtendedHours(Number(e.target.value))}
                  className="w-full p-2 rounded-xl border border-slate-200 font-black text-slate-800"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedResForExtend(null)}
                  className="flex-1 py-2 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={extending}
                  className="flex-1 py-2 bg-amber-600 text-white rounded-xl font-bold hover:bg-amber-700 transition shadow-sm"
                >
                  {extending ? 'Guardando...' : 'Aplicar Prórroga'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
