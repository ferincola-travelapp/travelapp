export type TripPaymentMethod = 'Efectivo' | 'Mercado Pago' | 'Billetera TravelCab';

export interface TravelCabPromotion {
  id: string;
  name: string;
  modalTitle: string;
  modalMessage: string;
  discountPct: number;
  enabled: boolean;
  paymentMethods: TripPaymentMethod[];
  specificDate?: string;
  startDate?: string;
  endDate?: string;
  daysOfWeek: string[];
  startTime?: string;
  endTime?: string;
  targetGender: 'all' | 'Femenino' | 'Masculino' | 'Otro';
  birthdayOnly?: boolean;
  minAge?: number | null;
  maxAge?: number | null;
  categories: string[];
}

export interface PrepaidPack {
  id: string;
  name: string;
  description: string;
  priceArs: number;
  bonusPct: number;
  creditArs: number;
  badge?: string;
  active: boolean;
  order?: number;
}

export const DEFAULT_PREPAID_PACKS: PrepaidPack[] = [
  {
    id: 'pack_20k',
    name: 'Pack Urbano $20.000',
    description: 'Cargás $20.000 y viajás por $22.000 (+10% de regalo).',
    priceArs: 20000,
    bonusPct: 10,
    creditArs: 22000,
    badge: '+10% REGALO',
    active: true,
    order: 1,
  },
  {
    id: 'pack_50k',
    name: 'Pack Frecuente $50.000',
    description: 'Cargás $50.000 y recibís $57.500 en tu Billetera TravelCab.',
    priceArs: 50000,
    bonusPct: 15,
    creditArs: 57500,
    badge: '+15% BONO',
    active: true,
    order: 2,
  },
  {
    id: 'pack_100k',
    name: 'Pack Ejecutivo $100.000',
    description: 'Cargás $100.000 y acreditamos $120.000 (+20% extra para tus traslados).',
    priceArs: 100000,
    bonusPct: 20,
    creditArs: 120000,
    badge: '+20% MÁXIMO',
    active: true,
    order: 3,
  },
];

function norm(val: unknown): string {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const DAYS_ES = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

function getLocalParts(now: Date) {
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return {
    yyyyMmDd: `${y}-${m}-${d}`,
    mmDd: `${m}-${d}`,
    dayNameNorm: DAYS_ES[now.getDay()] || 'lunes',
    hhMm: `${hh}:${mm}`,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

function computeAge(dob: string, refYear: number, refMonth: number, refDay: number): number | null {
  const match = String(dob || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const by = Number(match[1]);
  const bm = Number(match[2]);
  const bd = Number(match[3]);
  if (!by || !bm || !bd) return null;
  let age = refYear - by;
  if (refMonth < bm || (refMonth === bm && refDay < bd)) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

function matchesTimeWindow(hhMm: string, startTime?: string, endTime?: string): boolean {
  const s = String(startTime || '').trim();
  const e = String(endTime || '').trim();
  if (!s || !e) return true;
  if (s <= e) return hhMm >= s && hhMm <= e;
  return hhMm >= s || hhMm <= e;
}

export function evaluateSurprisePromotion(
  promotions: TravelCabPromotion[],
  params: {
    paymentMethod: TripPaymentMethod;
    category?: string;
    userGender?: string | null;
    userDob?: string | null;
    now?: Date;
  }
): TravelCabPromotion | null {
  if (!Array.isArray(promotions) || promotions.length === 0) return null;
  const nowParts = getLocalParts(params.now || new Date());
  const targetCat = norm(params.category || '');
  const targetGenderNorm = norm(params.userGender || '');
  const userAge = params.userDob
    ? computeAge(params.userDob, nowParts.year, nowParts.month, nowParts.day)
    : null;

  let best: TravelCabPromotion | null = null;
  for (const p of promotions) {
    if (!p || !p.enabled || !(Number(p.discountPct) > 0)) continue;

    const allowed = Array.isArray(p.paymentMethods) && p.paymentMethods.length > 0
      ? p.paymentMethods
      : ['Efectivo'];
    if (!allowed.includes(params.paymentMethod)) continue;

    if (Array.isArray(p.categories) && p.categories.length > 0 && !p.categories.includes('all')) {
      if (!targetCat || !p.categories.some((c) => norm(c) === targetCat)) continue;
    }

    if (p.targetGender && p.targetGender !== 'all') {
      if (!targetGenderNorm || norm(p.targetGender) !== targetGenderNorm) continue;
    }

    if (p.birthdayOnly) {
      const m = String(params.userDob || '').trim().match(/^\d{4}-(\d{2}-\d{2})/);
      if (!m || m[1] !== nowParts.mmDd) continue;
    }

    if (typeof p.minAge === 'number' && p.minAge > 0) {
      if (userAge === null || userAge < p.minAge) continue;
    }
    if (typeof p.maxAge === 'number' && p.maxAge > 0) {
      if (userAge === null || userAge > p.maxAge) continue;
    }

    if (p.specificDate && p.specificDate.trim()) {
      if (p.specificDate.trim() !== nowParts.yyyyMmDd) continue;
    } else {
      if (p.startDate && p.startDate.trim() && nowParts.yyyyMmDd < p.startDate.trim()) continue;
      if (p.endDate && p.endDate.trim() && nowParts.yyyyMmDd > p.endDate.trim()) continue;
    }

    const days = Array.isArray(p.daysOfWeek) ? p.daysOfWeek.map(norm) : ['todos los dias'];
    if (days.length > 0 && !days.includes('todos los dias')) {
      if (!days.includes(nowParts.dayNameNorm)) continue;
    }

    if (!matchesTimeWindow(nowParts.hhMm, p.startTime, p.endTime)) continue;

    if (!best || Number(p.discountPct) > Number(best.discountPct)) {
      best = p;
    }
  }
  return best;
}

export function computeTripPricing(params: {
  baseNetFare: number;
  electronicPaymentFeePct?: number;
  paymentMethod: TripPaymentMethod;
  matchedPromo?: TravelCabPromotion | null;
}) {
  const baseNetFare = Math.max(100, Math.round(Number(params.baseNetFare || 0)));
  const digitalFeePct = Math.max(0, Number(params.electronicPaymentFeePct || 0));
  const digitalListPrice = Math.round(baseNetFare * (1 + digitalFeePct / 100));

  if (params.paymentMethod === 'Billetera TravelCab') {
    return {
      baseNetFare,
      digitalFeePct,
      digitalListPrice,
      finalPrice: baseNetFare,
      commissionBaseFare: baseNetFare,
      discountAmount: 0,
      appliedPromo: null as TravelCabPromotion | null,
    };
  }

  const promo = params.matchedPromo || null;
  if (params.paymentMethod === 'Mercado Pago') {
    const discountAmount = promo
      ? Math.round(digitalListPrice * (Number(promo.discountPct) / 100))
      : 0;
    const finalPrice = Math.max(100, digitalListPrice - discountAmount);
    const commissionBaseFare = promo
      ? Math.max(100, Math.round(baseNetFare * (1 - Number(promo.discountPct) / 100)))
      : baseNetFare;
    return {
      baseNetFare,
      digitalFeePct,
      digitalListPrice,
      finalPrice,
      commissionBaseFare,
      discountAmount,
      appliedPromo: promo,
    };
  }

  // Efectivo
  const discountAmount = promo
    ? Math.round(digitalListPrice * (Number(promo.discountPct) / 100))
    : 0;
  const finalPrice = Math.max(100, digitalListPrice - discountAmount);
  return {
    baseNetFare,
    digitalFeePct,
    digitalListPrice,
    finalPrice,
    commissionBaseFare: finalPrice,
    discountAmount,
    appliedPromo: promo,
  };
}
