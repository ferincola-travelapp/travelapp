import type { TravelCabPromotion, PrepaidPack } from '@/types/logistics';

export type TripPaymentMethod = 'Efectivo' | 'Mercado Pago' | 'Billetera TravelCab';

export interface PromoEvaluationInput {
  paymentMethod: TripPaymentMethod;
  category?: string;
  userGender?: string | null;
  userDob?: string | null;
  now?: Date;
}

export interface TripPricingResult {
  baseNetFare: number;
  digitalFeePct: number;
  digitalListPrice: number;
  finalPrice: number;
  commissionBaseFare: number;
  discountAmount: number;
  appliedPromo: TravelCabPromotion | null;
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

function getArgentinaNowParts(date: Date): {
  yyyyMmDd: string;
  mmDd: string;
  dayNameNorm: string;
  hhMm: string;
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const y = lookup('year');
  const m = lookup('month');
  const d = lookup('day');
  const h = lookup('hour') === '24' ? '00' : lookup('hour');
  const min = lookup('minute');

  const weekdayStr = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    weekday: 'long',
  }).format(date);

  return {
    yyyyMmDd: `${y}-${m}-${d}`,
    mmDd: `${m}-${d}`,
    dayNameNorm: norm(weekdayStr),
    hhMm: `${h}:${min}`,
    year: Number(y),
    month: Number(m),
    day: Number(d),
  };
}

function computeAgeFromDob(dob: string, refYear: number, refMonth: number, refDay: number): number | null {
  const clean = String(dob || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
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
  input: PromoEvaluationInput
): TravelCabPromotion | null {
  if (!Array.isArray(promotions) || promotions.length === 0) return null;
  const nowParts = getArgentinaNowParts(input.now || new Date());
  const targetCat = norm(input.category || '');
  const targetGenderNorm = norm(input.userGender || '');
  const userAge = input.userDob
    ? computeAgeFromDob(input.userDob, nowParts.year, nowParts.month, nowParts.day)
    : null;

  let best: TravelCabPromotion | null = null;

  for (const p of promotions) {
    if (!p || !p.enabled || !(Number(p.discountPct) > 0)) continue;

    const allowedMethods = Array.isArray(p.paymentMethods) && p.paymentMethods.length > 0
      ? p.paymentMethods
      : ['Efectivo'];
    if (!allowedMethods.includes(input.paymentMethod)) continue;

    if (Array.isArray(p.categories) && p.categories.length > 0 && !p.categories.includes('all')) {
      const catOk = targetCat && p.categories.some((c) => norm(c) === targetCat);
      if (!catOk) continue;
    }

    if (p.targetGender && p.targetGender !== 'all') {
      if (!targetGenderNorm || norm(p.targetGender) !== targetGenderNorm) continue;
    }

    if (p.birthdayOnly) {
      const dobClean = String(input.userDob || '').trim();
      const dobMatch = dobClean.match(/^\d{4}-(\d{2}-\d{2})/);
      if (!dobMatch || dobMatch[1] !== nowParts.mmDd) continue;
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
}): TripPricingResult {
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
      appliedPromo: null,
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
