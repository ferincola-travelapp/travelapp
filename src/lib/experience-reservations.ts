// =============================================================================
// TRAVELAPP EXPERIENCE & LUNA VIAJERA — CIRCUITO UNIFICADO DE RESERVAS Y TRAZABILIDAD
// Fuente de verdad compartida entre Web, Marketplace, Hoteles B2B, Luna Viajera,
// Webhooks Mercado Pago, Portal Público /mi-reserva y Consola Operativa Concorde 360.
// =============================================================================

import { calculateTimeToPayDeadline } from '@/types/experiences';

export type ExperienceBusinessUnit = 'experience_b2b' | 'lunaviajera' | 'travelapp';

export type ReservationChannel =
  | 'web_experience'
  | 'marketplace_experience'
  | 'web_lunaviajera'
  | 'hotel_b2b'
  | 'affiliate'
  | 'manual_erp'
  | 'ota_emisivo';

export type CommercialStatus = 'Presupuestada' | 'Señada' | 'Confirmada' | 'Cancelada';

export type OperationalStatus =
  | 'pendiente_pago'
  | 'confirmada_sin_logistica'
  | 'logistica_asignada'
  | 'voucher_enviado'
  | 'en_curso'
  | 'finalizada'
  | 'reprogramada'
  | 'no_show'
  | 'cancelada';

export type TimelineEventType =
  | 'created'
  | 'payment_initiated'
  | 'payment_approved'
  | 'payment_pending'
  | 'payment_rejected'
  | 'payment_manual'
  | 'status_changed'
  | 'logistics_assigned'
  | 'pickup_confirmed'
  | 'voucher_sent'
  | 'whatsapp_sent'
  | 'checkin'
  | 'rescheduled'
  | 'ttl_extended'
  | 'cancelled'
  | 'note';

export interface NormalizedPassenger {
  fullName: string;
  dni: string;
  dob?: string;
  dietaryRestrictions?: string;
  phone?: string;
  isTitular?: boolean;
  checkedIn?: boolean;
  checkedInAt?: string | null;
}

export interface PaymentHistoryEntry {
  id?: string;
  date: string;
  amount: number;
  currency: string;
  method: string;
  concept?: string;
  reference?: string;
  actor?: string;
  mpPaymentId?: string;
}

export interface ReservationLogistics {
  pickupOrigin: string;
  originType: 'hotel' | 'custom_address' | 'meeting_point';
  roomNumber?: string;
  confirmedPickupTime?: string;
  pickupZone?: string;
  pickupOrder?: number;
  pickupConfirmed?: boolean;
  providerId?: string;
  providerName?: string;
  supplierLocator?: string;
  netCostSupplier?: number;
  supplierPaid?: boolean;
  coordinatorId?: string;
  coordinatorName?: string;
  coordinatorPhone?: string;
  vehicleLabel?: string;
  driverName?: string;
  driverPhone?: string;
  operationalNotes?: string;
}

export interface ReservationCommercial {
  partnerId?: string;
  partnerName?: string;
  partnerCategory?: string;
  branchName?: string;
  receptionistName?: string;
  affiliateRef?: string | null;
  commissionPct?: number;
  commissionAmount?: number;
  commissionStatus?: 'pending' | 'paid';
  discountCode?: string | null;
  discountPercent?: number;
  discountAmount?: number;
}

export interface ReservationVoucherState {
  voucherCode?: string;
  voucherSentAt?: string | null;
  voucherSentChannel?: 'whatsapp_api' | 'whatsapp_link' | 'email' | null;
  checkinStatus: 'pending' | 'partial' | 'boarded' | 'no_show';
  boardedCount: number;
  lastCheckinAt?: string | null;
}

export interface ReservationTimelineEvent {
  id: string;
  timestamp: string;
  type: TimelineEventType;
  title: string;
  detail?: string;
  actor: string;
  channel?: string;
  publicVisible?: boolean;
}

export interface NormalizedReservation {
  id: string;
  reservationCode: string;
  trackingToken: string;
  businessUnit: ExperienceBusinessUnit;
  channel: ReservationChannel;
  source: string;
  productType: string;
  isReceptiveExcursion: boolean;

  // Servicio y salida
  tourId: string;
  tourTitle: string;
  destination: string;
  departureDate: string;
  departureTime?: string;
  rescheduledFromDate?: string | null;
  roomCategory?: string;

  // Titular y manifiesto
  customerId?: string;
  nombrePasajero: string;
  emailPasajero: string;
  telefonoPasajero: string;
  dniPasajero: string;
  cantidadPersonas: number;
  passengersList: NormalizedPassenger[];

  // Operación & Logística
  logistics: ReservationLogistics;
  commercial: ReservationCommercial;
  voucher: ReservationVoucherState;

  // Finanzas
  financials: {
    currency: 'ARS' | 'USD';
    unitPrice: number;
    subtotal: number;
    discountAmount: number;
    totalPrice: number;
    paidAmount: number;
    balanceDue: number;
    requestedAdvance?: number;
    bookingMode?: string;
    paymentPlan?: string;
    paymentMethod?: string;
    paymentGateway?: string;
    mpPreferenceId?: string;
    mpCheckoutUrl?: string;
    mpPaymentId?: string;
    paymentsHistory: PaymentHistoryEntry[];
  };

  // Estados y plazos
  estado: CommercialStatus;
  operationalStatus: OperationalStatus;
  expiresAt?: string | null;
  timeToPayPolicy?: string | null;
  cancellationReason?: string | null;

  // Sucursal / Emisivo legacy compatibility
  branchId?: string;
  branchName?: string;
  tripSource?: string;
  independentServices?: any[];
  commercialAllocation?: any;
  notes?: string;

  // Trazabilidad inmutable
  timeline: ReservationTimelineEvent[];
  createdAt: string;
  updatedAt?: string;
}

export interface PublicReservationProjection {
  reservationCode: string;
  trackingToken: string;
  phoneLast4: string;
  emailHashPrefix: string;
  businessUnit: ExperienceBusinessUnit;
  tourTitle: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  paxCount: number;
  passengerDisplayNames: string[];
  pickupOrigin: string;
  confirmedPickupTime: string;
  pickupConfirmed: boolean;
  coordinatorName: string;
  coordinatorPhone: string;
  vehicleLabel: string;
  driverName: string;
  estado: CommercialStatus;
  operationalStatus: OperationalStatus;
  currency: 'ARS' | 'USD';
  totalPrice: number;
  paidAmount: number;
  balanceDue: number;
  requestedAdvance: number;
  expiresAt: string | null;
  checkinStatus: 'pending' | 'partial' | 'boarded' | 'no_show';
  boardedCount: number;
  voucherCode: string;
  publicTimeline: Array<{
    id: string;
    timestamp: string;
    type: TimelineEventType;
    title: string;
    detail?: string;
  }>;
  updatedAt: string;
}

export const OPERATIONAL_STATUS_META: Record<
  OperationalStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    dotClass: string;
    stepOrder: number;
  }
> = {
  pendiente_pago: {
    label: 'Pendiente de Pago (Time-to-Pay)',
    shortLabel: 'Pend. Pago',
    description: 'Cupo retenido temporalmente a la espera de seña o pago confirmado.',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    stepOrder: 1,
  },
  confirmada_sin_logistica: {
    label: 'Confirmada · Por Coordinar',
    shortLabel: 'Por Coordinar',
    description: 'Pago recibido o reserva B2B confirmada. Falta asignar pick-up, guía y móvil.',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-500',
    stepOrder: 2,
  },
  logistica_asignada: {
    label: 'Logística & Guía Asignados',
    shortLabel: 'Logística Lista',
    description: 'Horario de pick-up, guía/coordinador y vehículo confirmados internamente.',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-500',
    stepOrder: 3,
  },
  voucher_enviado: {
    label: 'Voucher & Pick-up Enviados',
    shortLabel: 'Voucher Enviado',
    description: 'El pasajero ya recibió su horario de retiro, contacto del guía y QR.',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
    dotClass: 'bg-violet-500',
    stepOrder: 4,
  },
  en_curso: {
    label: 'Check-in / En Curso',
    shortLabel: 'En Curso',
    description: 'Pasajeros abordados y excursión en ejecución.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
    stepOrder: 5,
  },
  finalizada: {
    label: 'Finalizada (Prestada)',
    shortLabel: 'Finalizada',
    description: 'Servicio completado satisfactoriamente.',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-600',
    stepOrder: 6,
  },
  reprogramada: {
    label: 'Reprogramada',
    shortLabel: 'Reprogramada',
    description: 'Fecha modificada por clima o solicitud del pasajero.',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
    stepOrder: 2,
  },
  no_show: {
    label: 'No-Show (Ausente)',
    shortLabel: 'No-Show',
    description: 'El pasajero no se presentó al punto de pick-up en horario.',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
    stepOrder: 6,
  },
  cancelada: {
    label: 'Cancelada / Arrepentimiento',
    shortLabel: 'Cancelada',
    description: 'Reserva anulada o dada de baja.',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
    dotClass: 'bg-red-500',
    stepOrder: 0,
  },
};

export const BUSINESS_UNIT_META: Record<
  ExperienceBusinessUnit,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  experience_b2b: {
    label: 'TravelApp Experience',
    shortLabel: 'Experience',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  lunaviajera: {
    label: 'Luna Viajera',
    shortLabel: 'Luna Viajera',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  travelapp: {
    label: 'TravelApp Emisivo',
    shortLabel: 'Emisivo',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
};

export const CHANNEL_LABELS: Record<ReservationChannel, string> = {
  web_experience: 'Web Experience',
  marketplace_experience: 'Marketplace Experience',
  web_lunaviajera: 'Web Luna Viajera',
  hotel_b2b: 'Recepción Hotel B2B',
  affiliate: 'Afiliado / Embajador',
  manual_erp: 'Reserva Asistida ERP',
  ota_emisivo: 'Marketplace Emisivo',
};

// =============================================================================
// GENERADORES DE CÓDIGOS, TOKENS Y EVENTOS
// =============================================================================

export function generateTrackingToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateReservationCode(
  unit: ExperienceBusinessUnit,
  channel?: ReservationChannel
): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  if (unit === 'lunaviajera') return `LV-${rand}`;
  if (channel === 'hotel_b2b') return `EXP-B2B-${Math.floor(10000 + Math.random() * 90000)}`;
  if (unit === 'travelapp') return `TA-EMI-${rand}`;
  return `EXP-${rand}`;
}

export function createTimelineEvent(params: {
  type: TimelineEventType;
  title: string;
  detail?: string;
  actor: string;
  channel?: string;
  publicVisible?: boolean;
  timestamp?: string;
}): ReservationTimelineEvent {
  return {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: params.timestamp || new Date().toISOString(),
    type: params.type,
    title: params.title,
    ...(params.detail ? { detail: params.detail } : {}),
    actor: params.actor,
    ...(params.channel ? { channel: params.channel } : {}),
    publicVisible: params.publicVisible ?? true,
  };
}

export function getPhoneLast4(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.slice(-4);
}

export function maskPassengerNameForPublic(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Pasajero';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0]?.toUpperCase() || ''}.`;
}

// =============================================================================
// NORMALIZADOR UNIVERSAL (COMPATIBLE CON 100% DE DOCUMENTOS LEGACY Y NUEVOS)
// =============================================================================

function normalizeTimestampToIso(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return new Date(val).toISOString();
  if (typeof val?.toDate === 'function') return val.toDate().toISOString();
  if (typeof val?.seconds === 'number') return new Date(val.seconds * 1000).toISOString();
  return new Date().toISOString();
}

export function inferBusinessUnit(id: string, data: any): ExperienceBusinessUnit {
  if (
    data?.businessUnit === 'lunaviajera' ||
    data?.businessUnit === 'experience_b2b' ||
    data?.businessUnit === 'travelapp'
  ) {
    return data.businessUnit;
  }
  const code = String(data?.reservationCode || data?.fileNumber || data?.fileCode || id || '').toUpperCase();
  const src = String(data?.source || data?.channel || data?.tripSource || '').toLowerCase();
  const unitStr = String(data?.businessUnit || '').toLowerCase();

  if (code.startsWith('LV-') || src.includes('luna') || unitStr.includes('luna')) {
    return 'lunaviajera';
  }
  if (
    code.startsWith('EXP-') ||
    code.startsWith('HTL-') ||
    src.includes('experience') ||
    src.includes('hotel_b2b') ||
    unitStr.includes('experience') ||
    data?.hotelId ||
    data?.partnerId ||
    data?.tourismVertical === 'receptivo' ||
    data?.productType === 'experiencia_dia' ||
    data?.productType === 'excursion_local' ||
    Boolean(data?.experienceId)
  ) {
    return 'experience_b2b';
  }
  return 'travelapp';
}

export function inferChannel(unit: ExperienceBusinessUnit, data: any): ReservationChannel {
  const rawChannel = String(data?.channel || '').toLowerCase();
  if (
    rawChannel === 'web_experience' ||
    rawChannel === 'marketplace_experience' ||
    rawChannel === 'web_lunaviajera' ||
    rawChannel === 'hotel_b2b' ||
    rawChannel === 'affiliate' ||
    rawChannel === 'manual_erp' ||
    rawChannel === 'ota_emisivo'
  ) {
    return rawChannel;
  }
  const src = String(data?.source || '').toLowerCase();
  if (data?.partnerId || data?.hotelId || rawChannel.includes('hotel') || src.includes('hotel')) {
    return 'hotel_b2b';
  }
  if (data?.affiliateRef) return 'affiliate';
  if (src.includes('luna') || unit === 'lunaviajera') return 'web_lunaviajera';
  if (src.includes('marketplace') && unit === 'travelapp') return 'ota_emisivo';
  if (src.includes('marketplace')) return 'marketplace_experience';
  if (src.includes('web_experience') || data?.experienceId) return 'web_experience';
  if (unit === 'experience_b2b') return 'marketplace_experience';
  return 'manual_erp';
}

export function normalizeCommercialStatus(rawEstado: any, rawStatus: any, paid: number, total: number): CommercialStatus {
  const combined = `${String(rawEstado || '')} ${String(rawStatus || '')}`.toLowerCase();
  if (combined.includes('cancel')) return 'Cancelada';
  if (combined.includes('confirm')) return 'Confirmada';
  if (combined.includes('señad') || combined.includes('senad') || combined.includes('deposit')) return 'Señada';
  if (total > 0 && paid >= total) return 'Confirmada';
  if (paid > 0 && paid < total) return 'Señada';
  return 'Presupuestada';
}

export function inferOperationalStatus(
  data: any,
  commercialStatus: CommercialStatus,
  logistics: ReservationLogistics,
  voucher: ReservationVoucherState
): OperationalStatus {
  const validOps: OperationalStatus[] = [
    'pendiente_pago',
    'confirmada_sin_logistica',
    'logistica_asignada',
    'voucher_enviado',
    'en_curso',
    'finalizada',
    'reprogramada',
    'no_show',
    'cancelada',
  ];
  if (validOps.includes(data?.operationalStatus)) {
    return data.operationalStatus;
  }
  if (commercialStatus === 'Cancelada') return 'cancelada';
  if (voucher.checkinStatus === 'no_show') return 'no_show';
  if (voucher.boardedCount > 0) return 'en_curso';
  if (voucher.voucherSentAt) return 'voucher_enviado';
  if (
    logistics.pickupConfirmed ||
    Boolean(logistics.confirmedPickupTime) ||
    Boolean(logistics.coordinatorName) ||
    Boolean(logistics.vehicleLabel)
  ) {
    return 'logistica_asignada';
  }
  if (commercialStatus === 'Confirmada' || commercialStatus === 'Señada') {
    return 'confirmada_sin_logistica';
  }
  return 'pendiente_pago';
}

export function normalizePassengersList(
  rawList: any,
  fallbackLeadName: string,
  fallbackDni: string,
  paxCount: number
): NormalizedPassenger[] {
  const sourceArray = Array.isArray(rawList) ? rawList : [];
  if (sourceArray.length > 0) {
    return sourceArray.map((item: any, idx: number) => {
      if (typeof item === 'string') {
        return {
          fullName: item.trim() || `${fallbackLeadName} (Pax ${idx + 1})`,
          dni: idx === 0 ? fallbackDni : '',
          dietaryRestrictions: 'Ninguna',
          isTitular: idx === 0,
          checkedIn: false,
          checkedInAt: null,
        };
      }
      return {
        fullName: String(item?.fullName || item?.name || (idx === 0 ? fallbackLeadName : `Pasajero ${idx + 1}`)),
        dni: String(item?.dni || (idx === 0 ? fallbackDni : '')),
        dob: item?.dob || '',
        dietaryRestrictions: item?.dietaryRestrictions || 'Ninguna',
        phone: item?.phone || '',
        isTitular: item?.isTitular ?? idx === 0,
        checkedIn: Boolean(item?.checkedIn),
        checkedInAt: item?.checkedInAt || null,
      };
    });
  }

  const count = Math.max(1, paxCount || 1);
  return Array.from({ length: count }, (_, idx) => ({
    fullName: idx === 0 ? fallbackLeadName : `Acompañante ${idx + 1}`,
    dni: idx === 0 ? fallbackDni : '',
    dietaryRestrictions: 'Ninguna',
    isTitular: idx === 0,
    checkedIn: false,
    checkedInAt: null,
  }));
}

export function normalizeReservationDoc(id: string, raw: Record<string, any> = {}): NormalizedReservation {
  const businessUnit = inferBusinessUnit(id, raw);
  const channel = inferChannel(businessUnit, raw);
  const code = String(
    raw.reservationCode || raw.fileNumber || raw.fileCode || raw.externalPaymentId || id
  );

  const leadName = String(
    raw.nombrePasajero || raw.passengerName || raw.customerName || 'Pasajero Titular'
  ).trim();
  const leadPhone = String(
    raw.telefonoPasajero || raw.passengerPhone || raw.customerPhone || ''
  ).trim();
  const leadEmail = String(
    raw.emailPasajero || raw.passengerEmail || raw.customerEmail || ''
  ).trim();
  const leadDni = String(raw.dniPasajero || raw.customerDni || '').trim();
  const paxCount = Math.max(
    1,
    Number(raw.cantidadPersonas || raw.paxCount || raw.quantity || 1)
  );

  const rawFin = raw.financials || {};
  const totalPrice = Number(
    rawFin.totalPrice ?? raw.totalAmount ?? raw.totalPrice ?? raw.amount ?? 0
  );
  const discountAmount = Number(rawFin.discountAmount ?? raw.discountAmount ?? 0);
  const subtotal = Number(rawFin.subtotal ?? raw.subtotalAmount ?? totalPrice + discountAmount);
  const unitPrice = Number(
    rawFin.unitPrice ?? raw.unitPrice ?? (paxCount > 0 ? Math.round(subtotal / paxCount) : totalPrice)
  );
  const rawPaid =
    rawFin.paidAmount !== undefined
      ? Number(rawFin.paidAmount)
      : raw.paidAmount !== undefined
      ? Number(raw.paidAmount)
      : String(raw.estado || raw.status || '').toLowerCase() === 'confirmada'
      ? totalPrice
      : 0;
  const paidAmount = Math.max(0, rawPaid);
  const balanceDue = Math.max(0, totalPrice - paidAmount);
  const currency: 'ARS' | 'USD' =
    (rawFin.currency || raw.currency) === 'USD' ? 'USD' : 'ARS';

  const estado = normalizeCommercialStatus(raw.estado, raw.status, paidAmount, totalPrice);

  const passengersList = normalizePassengersList(
    raw.passengersList || raw.passengerNames,
    leadName,
    leadDni,
    paxCount
  );

  const rawLogistics = raw.logistics || {};
  const pickupOrigin = String(
    rawLogistics.pickupOrigin ||
      raw.pickupOrigin ||
      raw.passengerHotel ||
      raw.pickupLocation ||
      'A confirmar'
  );

  const originTypeRaw = String(rawLogistics.originType || raw.originType || 'hotel').toLowerCase();
  const originType: ReservationLogistics['originType'] =
    originTypeRaw.includes('custom') || originTypeRaw.includes('direccion')
      ? 'custom_address'
      : originTypeRaw.includes('meeting') || originTypeRaw.includes('encuentro')
      ? 'meeting_point'
      : 'hotel';

  const logistics: ReservationLogistics = {
    pickupOrigin,
    originType,
    roomNumber: rawLogistics.roomNumber || raw.roomNumber || '',
    confirmedPickupTime: rawLogistics.confirmedPickupTime || '',
    pickupZone: rawLogistics.pickupZone || '',
    pickupOrder: Number(rawLogistics.pickupOrder || 0),
    pickupConfirmed: Boolean(rawLogistics.pickupConfirmed),
    providerId: rawLogistics.providerId || '',
    providerName: rawLogistics.providerName || raw.operatorName || raw.operatedBy || '',
    supplierLocator: rawLogistics.supplierLocator || '',
    netCostSupplier: Number(rawLogistics.netCostSupplier || 0),
    supplierPaid: Boolean(rawLogistics.supplierPaid),
    coordinatorId: rawLogistics.coordinatorId || '',
    coordinatorName: rawLogistics.coordinatorName || '',
    coordinatorPhone: rawLogistics.coordinatorPhone || '',
    vehicleLabel: rawLogistics.vehicleLabel || '',
    driverName: rawLogistics.driverName || '',
    driverPhone: rawLogistics.driverPhone || '',
    operationalNotes: rawLogistics.operationalNotes || raw.notes || '',
  };

  const boardedCount = passengersList.filter((p) => p.checkedIn).length;
  const rawVoucher = raw.voucher || {};
  const checkinStatus: ReservationVoucherState['checkinStatus'] =
    rawVoucher.checkinStatus ||
    (boardedCount >= paxCount && paxCount > 0
      ? 'boarded'
      : boardedCount > 0
      ? 'partial'
      : 'pending');

  const voucher: ReservationVoucherState = {
    voucherCode: rawVoucher.voucherCode || code,
    voucherSentAt: rawVoucher.voucherSentAt || null,
    voucherSentChannel: rawVoucher.voucherSentChannel || null,
    checkinStatus,
    boardedCount,
    lastCheckinAt: rawVoucher.lastCheckinAt || null,
  };

  const operationalStatus = inferOperationalStatus(raw, estado, logistics, voucher);

  const rawCommercial = raw.commercial || {};
  const commissionPct = Number(
    rawCommercial.commissionPct ?? raw.hotelCommissionPct ?? 0
  );
  const commissionAmount = Number(
    rawCommercial.commissionAmount ??
      raw.hotelCommissionAmount ??
      raw.commercialAllocation?.promoterCommissionAmount ??
      (commissionPct > 0 ? Math.round((totalPrice * commissionPct) / 100) : 0)
  );

  const commercial: ReservationCommercial = {
    partnerId: rawCommercial.partnerId || raw.partnerId || raw.hotelId || '',
    partnerName:
      rawCommercial.partnerName || raw.partnerName || raw.hotelName || raw.hotelPartnerName || '',
    partnerCategory: rawCommercial.partnerCategory || raw.partnerCategory || '',
    branchName: rawCommercial.branchName || raw.branchName || '',
    receptionistName: rawCommercial.receptionistName || raw.receptionistName || '',
    affiliateRef: rawCommercial.affiliateRef ?? raw.affiliateRef ?? null,
    commissionPct,
    commissionAmount,
    commissionStatus:
      rawCommercial.commissionStatus ||
      (raw.commissionStatus === 'paid' || raw.hotelCommissionStatus === 'Cobrada'
        ? 'paid'
        : 'pending'),
    discountCode: rawCommercial.discountCode ?? raw.discountCode ?? null,
    discountPercent: Number(rawCommercial.discountPercent ?? raw.discountPercent ?? 0),
    discountAmount,
  };

  const createdAt = normalizeTimestampToIso(raw.createdAt || raw.timestamp);
  const rawTimeline: ReservationTimelineEvent[] = Array.isArray(raw.timeline)
    ? raw.timeline
    : [
        {
          id: `legacy_created_${id}`,
          timestamp: createdAt,
          type: 'created',
          title: `Reserva registrada (${CHANNEL_LABELS[channel]})`,
          detail: `${paxCount} pax · ${pickupOrigin}`,
          actor: raw.receptionistName || leadName,
          channel,
          publicVisible: true,
        },
      ];

  const isReceptiveExcursion =
    businessUnit === 'experience_b2b' ||
    businessUnit === 'lunaviajera' ||
    raw.productType === 'experiencia_dia' ||
    raw.productType === 'excursion_local';

  return {
    id,
    reservationCode: code,
    trackingToken: String(raw.trackingToken || ''),
    businessUnit,
    channel,
    source: String(raw.source || CHANNEL_LABELS[channel]),
    productType: String(raw.productType || (isReceptiveExcursion ? 'experiencia_dia' : 'paquete_viaje')),
    isReceptiveExcursion,
    tourId: String(raw.tourId || raw.experienceId || ''),
    tourTitle: String(raw.tourTitle || raw.experienceTitle || raw.tourName || 'Experiencia TravelApp'),
    destination: String(raw.destination || raw.region || 'Norte Argentino'),
    departureDate: String(raw.departureDate || raw.bookingDate || ''),
    departureTime: String(raw.departureTime || ''),
    rescheduledFromDate: raw.rescheduledFromDate || null,
    roomCategory: raw.roomCategory || undefined,
    customerId: raw.customerId || '',
    nombrePasajero: leadName,
    emailPasajero: leadEmail,
    telefonoPasajero: leadPhone,
    dniPasajero: leadDni,
    cantidadPersonas: paxCount,
    passengersList,
    logistics,
    commercial,
    voucher,
    financials: {
      currency,
      unitPrice,
      subtotal,
      discountAmount,
      totalPrice,
      paidAmount,
      balanceDue,
      requestedAdvance: Number(rawFin.requestedAdvance || 0),
      bookingMode: rawFin.bookingMode || raw.bookingMode || '',
      paymentPlan: rawFin.paymentPlan || 'full',
      paymentMethod: rawFin.paymentMethod || raw.paymentMethod || raw.paymentMethodUsed || '',
      paymentGateway: rawFin.paymentGateway || raw.paymentGateway || '',
      mpPreferenceId: rawFin.mpPreferenceId || raw.mpPreferenceId || '',
      mpCheckoutUrl: rawFin.mpCheckoutUrl || raw.mpCheckoutUrl || '',
      mpPaymentId: rawFin.mpPaymentId || raw.mpPaymentId || '',
      paymentsHistory: Array.isArray(rawFin.paymentsHistory) ? rawFin.paymentsHistory : [],
    },
    estado,
    operationalStatus,
    expiresAt: raw.expiresAt || raw.timeToPayDeadline || null,
    timeToPayPolicy: raw.timeToPayPolicy || null,
    cancellationReason: raw.cancellationReason || null,
    branchId: raw.branchId || '3',
    branchName: raw.branchName || (businessUnit === 'travelapp' ? 'Sucursal Central' : 'Base Tucumán / NOA'),
    tripSource: raw.tripSource || channel,
    independentServices: Array.isArray(raw.independentServices) ? raw.independentServices : [],
    commercialAllocation: raw.commercialAllocation || null,
    notes: raw.notes || '',
    timeline: rawTimeline,
    createdAt,
    updatedAt: raw.updatedAt ? normalizeTimestampToIso(raw.updatedAt) : undefined,
  };
}

// =============================================================================
// CONSTRUCTOR DE PAYLOAD ESTANDARIZADO PARA CREACIÓN DE NUEVAS RESERVAS
// =============================================================================

export interface CreateReservationInput {
  businessUnit: ExperienceBusinessUnit;
  channel: ReservationChannel;
  source?: string;
  tourId: string;
  tourTitle: string;
  destination?: string;
  productType?: string;
  departureDate?: string;
  departureTime?: string;
  paxCount: number;
  passengerNames: string[] | NormalizedPassenger[];
  passengerPhone: string;
  passengerEmail?: string;
  passengerDni?: string;
  pickupOrigin: string;
  originType?: 'hotel' | 'custom_address' | 'meeting_point';
  roomNumber?: string;
  unitPrice: number;
  currency?: 'ARS' | 'USD';
  discountCode?: string | null;
  discountPercent?: number;
  discountAmount?: number;
  bookingMode: 'time_to_pay' | 'buy_mercadopago' | 'sena_30_mp' | 'hotel_counter' | 'assisted_erp';
  requestedAdvance?: number;
  paidAmountNow?: number;
  paymentMethod?: string;
  affiliateRef?: string | null;
  partnerId?: string;
  partnerName?: string;
  partnerCategory?: string;
  branchName?: string;
  receptionistName?: string;
  commissionPct?: number;
  notes?: string;
  userId?: string;
}

export function buildNewReservationDocument(input: CreateReservationInput) {
  const nowIso = new Date().toISOString();
  const reservationCode = generateReservationCode(input.businessUnit, input.channel);
  const trackingToken = generateTrackingToken();
  const paxCount = Math.max(1, Number(input.paxCount) || 1);

  const normalizedPax: NormalizedPassenger[] =
    Array.isArray(input.passengerNames) && input.passengerNames.length > 0
      ? input.passengerNames.map((p: any, idx: number) =>
          typeof p === 'string'
            ? {
                fullName: p.trim() || `Pasajero ${idx + 1}`,
                dni: idx === 0 ? (input.passengerDni || '').trim() : '',
                dietaryRestrictions: 'Ninguna',
                isTitular: idx === 0,
                checkedIn: false,
                checkedInAt: null,
              }
            : {
                fullName: String(p.fullName || `Pasajero ${idx + 1}`).trim(),
                dni: String(p.dni || (idx === 0 ? input.passengerDni || '' : '')).trim(),
                dob: p.dob || '',
                dietaryRestrictions: p.dietaryRestrictions || 'Ninguna',
                isTitular: p.isTitular ?? idx === 0,
                checkedIn: false,
                checkedInAt: null,
              }
        )
      : [
          {
            fullName: 'Pasajero Titular',
            dni: (input.passengerDni || '').trim(),
            dietaryRestrictions: 'Ninguna',
            isTitular: true,
            checkedIn: false,
            checkedInAt: null,
          },
        ];

  const leadName = normalizedPax[0]?.fullName || 'Pasajero Titular';
  const leadPhone = String(input.passengerPhone || '').trim();
  const leadEmail = String(input.passengerEmail || '').trim();
  const leadDni = String(input.passengerDni || normalizedPax[0]?.dni || '').trim();

  const unitPrice = Math.max(0, Number(input.unitPrice) || 0);
  const subtotal = unitPrice * paxCount;
  const discountPercent = Math.max(0, Number(input.discountPercent) || 0);
  const discountAmount =
    input.discountAmount !== undefined
      ? Math.max(0, Number(input.discountAmount))
      : discountPercent > 0
      ? Math.round((subtotal * discountPercent) / 100)
      : 0;
  const totalPrice = Math.max(0, subtotal - discountAmount);
  const paidAmount = Math.max(0, Number(input.paidAmountNow) || 0);
  const balanceDue = Math.max(0, totalPrice - paidAmount);
  const requestedAdvance =
    input.requestedAdvance !== undefined
      ? Math.max(0, Number(input.requestedAdvance))
      : input.bookingMode === 'sena_30_mp'
      ? Math.round(totalPrice * 0.3)
      : totalPrice;

  const currency: 'ARS' | 'USD' = input.currency === 'USD' ? 'USD' : 'ARS';
  const ttl = calculateTimeToPayDeadline(input.departureDate || undefined);

  const estado: CommercialStatus =
    paidAmount >= totalPrice && totalPrice > 0
      ? 'Confirmada'
      : paidAmount > 0
      ? 'Señada'
      : input.bookingMode === 'hotel_counter'
      ? 'Confirmada'
      : 'Presupuestada';

  const operationalStatus: OperationalStatus =
    estado === 'Confirmada' || estado === 'Señada'
      ? 'confirmada_sin_logistica'
      : 'pendiente_pago';

  const commissionPct = Number(input.commissionPct || 0);
  const commissionAmount =
    commissionPct > 0 ? Math.round((totalPrice * commissionPct) / 100) : 0;

  const paymentsHistory: PaymentHistoryEntry[] =
    paidAmount > 0
      ? [
          {
            id: `pay_${Date.now()}`,
            date: nowIso,
            amount: paidAmount,
            currency,
            method: input.paymentMethod || 'Efectivo / Mostrador',
            concept:
              paidAmount >= totalPrice ? 'Pago Total en Reserva' : 'Seña Inicial de Reserva',
            actor: input.receptionistName || leadName,
          },
        ]
      : [];

  const initialTimeline: ReservationTimelineEvent[] = [
    createTimelineEvent({
      type: 'created',
      title: `Reserva creada vía ${CHANNEL_LABELS[input.channel]}`,
      detail: `${input.tourTitle} · ${paxCount} pax · Retiro: ${input.pickupOrigin}${
        input.departureDate ? ` · Salida: ${input.departureDate}` : ''
      }`,
      actor: input.receptionistName || leadName,
      channel: input.channel,
      publicVisible: true,
      timestamp: nowIso,
    }),
  ];

  if (paidAmount > 0) {
    initialTimeline.push(
      createTimelineEvent({
        type: 'payment_manual',
        title: `Pago inicial registrado ($${paidAmount.toLocaleString('es-AR')} ${currency})`,
        detail: input.paymentMethod || 'Mostrador',
        actor: input.receptionistName || 'Operaciones',
        channel: input.channel,
        publicVisible: true,
        timestamp: nowIso,
      })
    );
  }

  const docData: Record<string, any> = {
    id: reservationCode,
    reservationCode,
    fileNumber: reservationCode,
    externalPaymentId: reservationCode,
    trackingToken,
    businessUnit: input.businessUnit,
    tourismVertical: input.businessUnit === 'travelapp' ? 'emisivo' : 'receptivo',
    channel: input.channel,
    source: input.source || CHANNEL_LABELS[input.channel],
    productType:
      input.productType ||
      (input.businessUnit === 'lunaviajera' ? 'excursion_local' : 'experiencia_dia'),

    // Servicio
    tourId: input.tourId,
    experienceId: input.tourId,
    tourTitle: input.tourTitle,
    experienceTitle: input.tourTitle,
    destination: input.destination || 'Tucumán / NOA',
    departureDate: input.departureDate || '',
    bookingDate: input.departureDate || '',
    departureTime: input.departureTime || '',

    // Pasajeros
    ...(input.userId ? { userId: input.userId } : {}),
    nombrePasajero: leadName,
    passengerName: leadName,
    customerName: leadName,
    telefonoPasajero: leadPhone,
    passengerPhone: leadPhone,
    customerPhone: leadPhone,
    emailPasajero: leadEmail,
    passengerEmail: leadEmail,
    dniPasajero: leadDni,
    customerDni: leadDni,
    cantidadPersonas: paxCount,
    paxCount,
    quantity: paxCount,
    passengersList: normalizedPax,
    passengerNames: normalizedPax.map((p) => p.fullName),

    // Logística & Pick-up
    pickupOrigin: input.pickupOrigin,
    passengerHotel: input.pickupOrigin,
    pickupLocation: input.pickupOrigin,
    originType: input.originType || 'hotel',
    logistics: {
      pickupOrigin: input.pickupOrigin,
      originType: input.originType || 'hotel',
      roomNumber: input.roomNumber || '',
      confirmedPickupTime: '',
      pickupZone: '',
      pickupOrder: 0,
      pickupConfirmed: false,
      providerId: '',
      providerName: input.businessUnit === 'lunaviajera' ? 'Luna Viajera Operador Local' : 'TravelApp Experience NOA',
      supplierLocator: '',
      netCostSupplier: 0,
      supplierPaid: false,
      coordinatorId: '',
      coordinatorName: '',
      coordinatorPhone: '',
      vehicleLabel: '',
      driverName: '',
      driverPhone: '',
      operationalNotes: input.notes || '',
    },

    // Comercial / B2B / Afiliados
    affiliateRef: input.affiliateRef || null,
    partnerId: input.partnerId || null,
    hotelId: input.partnerId || null,
    partnerName: input.partnerName || null,
    hotelName: input.partnerName || null,
    partnerCategory: input.partnerCategory || null,
    branchName: input.branchName || 'Base Tucumán / NOA',
    branchId: '3',
    receptionistName: input.receptionistName || null,
    hotelCommissionPct: commissionPct,
    hotelCommissionAmount: commissionAmount,
    commissionStatus: 'pending',
    discountCode: input.discountCode || null,
    discountPercent,
    discountAmount,
    commercial: {
      partnerId: input.partnerId || '',
      partnerName: input.partnerName || '',
      partnerCategory: input.partnerCategory || '',
      branchName: input.branchName || 'Base Tucumán / NOA',
      receptionistName: input.receptionistName || '',
      affiliateRef: input.affiliateRef || null,
      commissionPct,
      commissionAmount,
      commissionStatus: 'pending',
      discountCode: input.discountCode || null,
      discountPercent,
      discountAmount,
    },

    // Voucher & Check-in
    voucher: {
      voucherCode: reservationCode,
      voucherSentAt: null,
      voucherSentChannel: null,
      checkinStatus: 'pending',
      boardedCount: 0,
      lastCheckinAt: null,
    },

    // Finanzas
    bookingMode: input.bookingMode,
    totalAmount: totalPrice,
    amount: totalPrice,
    currency,
    financials: {
      currency,
      unitPrice,
      subtotal,
      discountAmount,
      totalPrice,
      paidAmount,
      balanceDue,
      pendingAmount: balanceDue,
      requestedAdvance,
      bookingMode: input.bookingMode,
      paymentPlan: input.bookingMode === 'sena_30_mp' ? 'deposit' : 'full',
      paymentMethod: input.paymentMethod || (input.bookingMode === 'time_to_pay' ? 'Time-to-Pay' : 'Mercado Pago'),
      paymentGateway:
        input.bookingMode === 'buy_mercadopago' || input.bookingMode === 'sena_30_mp'
          ? 'MERCADOPAGO'
          : 'MANUAL',
      paymentsHistory,
    },

    // Estados
    estado,
    status: estado,
    operationalStatus,
    expiresAt: estado === 'Confirmada' ? null : ttl.deadlineIso,
    timeToPayDeadline: estado === 'Confirmada' ? null : ttl.deadlineIso,
    timeToPayPolicy: estado === 'Confirmada' ? null : ttl.label,
    notes: input.notes || '',
    timeline: initialTimeline,
    timestamp: Date.now(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    reservationCode,
    trackingToken,
    ttl,
    docData,
  };
}

// =============================================================================
// PROYECCIÓN PÚBLICA SANITIZADA (PARA /mi-reserva Y /checkout/success SIN EXPONER PII)
// =============================================================================

export function buildPublicReservationProjection(
  res: NormalizedReservation
): PublicReservationProjection {
  return {
    reservationCode: res.reservationCode,
    trackingToken: res.trackingToken || '',
    phoneLast4: getPhoneLast4(res.telefonoPasajero),
    emailHashPrefix: (res.emailPasajero || '').trim().toLowerCase().slice(0, 6),
    businessUnit: res.businessUnit,
    tourTitle: res.tourTitle,
    destination: res.destination,
    departureDate: res.departureDate || '',
    departureTime: res.departureTime || '',
    paxCount: res.cantidadPersonas,
    passengerDisplayNames: res.passengersList.map((p) => maskPassengerNameForPublic(p.fullName)),
    pickupOrigin: res.logistics.pickupOrigin || 'A confirmar',
    confirmedPickupTime: res.logistics.confirmedPickupTime || '',
    pickupConfirmed: Boolean(res.logistics.pickupConfirmed),
    coordinatorName: res.logistics.coordinatorName || '',
    coordinatorPhone: res.logistics.coordinatorPhone || '',
    vehicleLabel: res.logistics.vehicleLabel || '',
    driverName: res.logistics.driverName || '',
    estado: res.estado,
    operationalStatus: res.operationalStatus,
    currency: res.financials.currency,
    totalPrice: res.financials.totalPrice,
    paidAmount: res.financials.paidAmount,
    balanceDue: res.financials.balanceDue,
    requestedAdvance: res.financials.requestedAdvance || res.financials.balanceDue,
    expiresAt: res.expiresAt || null,
    checkinStatus: res.voucher.checkinStatus,
    boardedCount: res.voucher.boardedCount,
    voucherCode: res.voucher.voucherCode || res.reservationCode,
    publicTimeline: (res.timeline || [])
      .filter((e) => e.publicVisible !== false && e.type !== 'note')
      .slice(-20)
      .map((e) => ({
        id: e.id,
        timestamp: e.timestamp,
        type: e.type,
        title: e.title,
        ...(e.detail ? { detail: e.detail } : {}),
      })),
    updatedAt: new Date().toISOString(),
  };
}

// =============================================================================
// PLANTILLAS DE MENSAJES WHATSAPP (PASAJERO · GUÍA/CHOFER · RECEPCIÓN HOTEL)
// =============================================================================

export function buildTrackingUrl(
  baseOrigin: string,
  reservationCode: string,
  trackingToken?: string
): string {
  const cleanOrigin = (baseOrigin || 'https://experience.travelapp.ar').replace(/\/$/, '');
  const tokenQuery = trackingToken ? `?t=${encodeURIComponent(trackingToken)}` : '';
  return `${cleanOrigin}/mi-reserva/${encodeURIComponent(reservationCode)}${tokenQuery}`;
}

export function buildWhatsAppTemplates(res: NormalizedReservation, baseOrigin: string) {
  const brand = res.businessUnit === 'lunaviajera' ? 'Luna Viajera' : 'TravelApp Experience';
  const trackingUrl = buildTrackingUrl(baseOrigin, res.reservationCode, res.trackingToken);
  const fin = res.financials;
  const dateStr = res.departureDate || 'A coordinar';
  const pickupTimeStr = res.logistics.confirmedPickupTime || 'A confirmar por coordinación';
  const paxNames = res.passengersList.map((p, i) => `${i + 1}. ${p.fullName}${p.dni ? ` (DNI ${p.dni})` : ''}`).join('\n');

  const passengerConfirmation =
    `¡Hola ${res.nombrePasajero}! 🙌\n` +
    `Te confirmamos tu reserva en *${brand}*:\n\n` +
    `🎫 *Código:* ${res.reservationCode}\n` +
    `🏔️ *Excursión:* ${res.tourTitle}\n` +
    `📅 *Fecha:* ${dateStr}\n` +
    `👥 *Pasajeros:* ${res.cantidadPersonas}\n` +
    `📍 *Punto de retiro:* ${res.logistics.pickupOrigin}\n` +
    `💳 *Estado:* ${res.estado} (Abonado: $${fin.paidAmount.toLocaleString('es-AR')} ${fin.currency}${
      fin.balanceDue > 0 ? ` · Saldo: $${fin.balanceDue.toLocaleString('es-AR')} ${fin.currency}` : ''
    })\n\n` +
    `🔗 *Seguí tu reserva y descargá tu Voucher QR acá:*\n${trackingUrl}\n\n` +
    `¡Gracias por elegir TravelApp S.A.S.!`;

  const passengerPickupVoucher =
    `¡Hola ${res.nombrePasajero}! 🚐✨\n` +
    `Ya está *confirmada la logística* de tu excursión con *${brand}*:\n\n` +
    `🎫 *Voucher:* ${res.reservationCode}\n` +
    `🏔️ *Excursión:* ${res.tourTitle}\n` +
    `📅 *Fecha:* ${dateStr}\n` +
    `📍 *Pick-up:* ${res.logistics.pickupOrigin}\n` +
    `⏰ *Horario confirmado de retiro:* ${pickupTimeStr}\n` +
    (res.logistics.coordinatorName
      ? `🧭 *Guía / Coordinador:* ${res.logistics.coordinatorName}${
          res.logistics.coordinatorPhone ? ` (${res.logistics.coordinatorPhone})` : ''
        }\n`
      : '') +
    (res.logistics.vehicleLabel ? `🚐 *Unidad:* ${res.logistics.vehicleLabel}\n` : '') +
    (fin.balanceDue > 0
      ? `💵 *Saldo pendiente a abonar:* $${fin.balanceDue.toLocaleString('es-AR')} ${fin.currency}\n`
      : `✅ *Pago:* Saldado 100%\n`) +
    `\n📱 *Presentá tu QR de embarque desde este enlace:*\n${trackingUrl}\n\n` +
    `Te pedimos estar listo 10 minutos antes en recepción/puerta. ¡Buen viaje!`;

  const passengerBalanceLink =
    `¡Hola ${res.nombrePasajero}! 💳\n` +
    `Te compartimos los datos para completar el pago de tu reserva *${res.reservationCode}* (${res.tourTitle}):\n\n` +
    `• *Total:* $${fin.totalPrice.toLocaleString('es-AR')} ${fin.currency}\n` +
    `• *Abonado:* $${fin.paidAmount.toLocaleString('es-AR')} ${fin.currency}\n` +
    `• *Saldo pendiente:* $${fin.balanceDue.toLocaleString('es-AR')} ${fin.currency}\n\n` +
    (fin.mpCheckoutUrl
      ? `🔗 *Link oficial de Mercado Pago:*\n${fin.mpCheckoutUrl}\n\n`
      : '') +
    `🔗 *También podés abonar y ver tu voucher desde:*\n${trackingUrl}`;

  const guideOrder =
    `📋 *ORDEN DE SERVICIO — ${brand}*\n` +
    `🎫 *Reserva:* ${res.reservationCode}\n` +
    `🏔️ *Excursión:* ${res.tourTitle}\n` +
    `📅 *Fecha:* ${dateStr}\n` +
    `⏰ *Pick-up:* ${pickupTimeStr}\n` +
    `📍 *Lugar:* ${res.logistics.pickupOrigin}${res.logistics.roomNumber ? ` (Hab. ${res.logistics.roomNumber})` : ''}\n` +
    `📞 *Tel. Titular:* ${res.telefonoPasajero || 'No informado'}\n` +
    `👥 *Manifiesto (${res.cantidadPersonas} pax):*\n${paxNames}\n\n` +
    (fin.balanceDue > 0
      ? `⚠️ *COBRAR SALDO AL ABORDAR:* $${fin.balanceDue.toLocaleString('es-AR')} ${fin.currency}\n`
      : `✅ *SALDADO 100% — NO COBRAR*\n`) +
    (res.logistics.operationalNotes ? `📝 *Notas:* ${res.logistics.operationalNotes}\n` : '');

  const hotelReceptionNotice =
    `Hola equipo de *${res.commercial.partnerName || res.logistics.pickupOrigin}* 👋\n` +
    `Les confirmamos la logística de pick-up para su huésped reservado vía *${brand}*:\n\n` +
    `🎫 *Reserva:* ${res.reservationCode}\n` +
    `👤 *Huésped:* ${res.nombrePasajero} (${res.cantidadPersonas} pax)\n` +
    `🏔️ *Excursión:* ${res.tourTitle}\n` +
    `📅 *Fecha:* ${dateStr}\n` +
    `⏰ *Horario de retiro en lobby:* ${pickupTimeStr}\n` +
    (res.logistics.coordinatorName ? `🧭 *Guía/Chofer:* ${res.logistics.coordinatorName}\n` : '') +
    (res.logistics.vehicleLabel ? `🚐 *Vehículo:* ${res.logistics.vehicleLabel}\n` : '') +
    `\n¡Muchas gracias por la coordinación! — Equipo TravelApp Experience`;

  return {
    trackingUrl,
    passengerConfirmation,
    passengerPickupVoucher,
    passengerBalanceLink,
    guideOrder,
    hotelReceptionNotice,
  };
}

export function buildDailyManifestWhatsApp(
  dateStr: string,
  tourTitle: string,
  items: NormalizedReservation[]
): string {
  const sorted = [...items].sort((a, b) => {
    const orderDiff = (a.logistics.pickupOrder || 999) - (b.logistics.pickupOrder || 999);
    if (orderDiff !== 0) return orderDiff;
    return (a.logistics.confirmedPickupTime || '99:99').localeCompare(
      b.logistics.confirmedPickupTime || '99:99'
    );
  });

  const totalPax = sorted.reduce((s, r) => s + r.cantidadPersonas, 0);
  const totalCashDue = sorted
    .filter((r) => r.financials.currency === 'ARS')
    .reduce((s, r) => s + r.financials.balanceDue, 0);

  const lines = sorted.map((r, idx) => {
    const time = r.logistics.confirmedPickupTime || 'A conf.';
    const due =
      r.financials.balanceDue > 0
        ? `⚠️ Cobrar $${r.financials.balanceDue.toLocaleString('es-AR')} ${r.financials.currency}`
        : '✅ Saldado';
    const paxList = r.passengersList.map((p) => p.fullName).join(', ');
    return (
      `*${idx + 1}) ${time} — ${r.logistics.pickupOrigin}*\n` +
      `   • ${r.reservationCode} | ${r.cantidadPersonas} pax: ${paxList}\n` +
      `   • Tel: ${r.telefonoPasajero || '-'} | ${due}` +
      (r.logistics.operationalNotes ? `\n   • Nota: ${r.logistics.operationalNotes}` : '')
    );
  });

  return (
    `📋 *HOJA DE RUTA DIARIA — TravelApp Experience / Luna Viajera*\n` +
    `🏔️ *Excursión:* ${tourTitle}\n` +
    `📅 *Fecha:* ${dateStr || 'Sin fecha'}\n` +
    `👥 *Total Pasajeros:* ${totalPax} pax (${sorted.length} reservas)\n` +
    `💵 *Total saldo a cobrar a bordo (ARS):* $${totalCashDue.toLocaleString('es-AR')}\n\n` +
    lines.join('\n\n')
  );
}
