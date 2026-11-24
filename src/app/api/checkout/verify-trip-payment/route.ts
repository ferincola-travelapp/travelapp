import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareGetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import {
  getMpTokenForBusinessUnit,
  getValidDriverMpToken,
} from '@/lib/mp-oauth';

// GET /api/checkout/verify-trip-payment?tripId=...&payment_id=...
// Verifica el pago real contra la API de Mercado Pago al volver desde Checkout Pro
// (respaldo inmediato al webhook para desbloquear el inicio del viaje al instante).
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const tripId = url.searchParams.get('tripId') || '';
    const paymentId =
      url.searchParams.get('payment_id') ||
      url.searchParams.get('collection_id') ||
      '';

    if (!tripId) {
      return NextResponse.json({ ok: false, error: 'tripId requerido' }, { status: 400 });
    }

    const tripSnap = await adminAwareGetDoc('trips', tripId).catch(() => null);
    if (!tripSnap?.exists || !tripSnap.data()) {
      return NextResponse.json({ ok: false, error: 'Viaje no encontrado' }, { status: 404 });
    }

    const trip = tripSnap.data();

    if (trip.paymentStatus === 'paid') {
      return NextResponse.json({
        ok: true,
        paid: true,
        paymentStatus: 'paid',
        paymentId: trip.mpPaymentId || trip.paymentId || paymentId,
        trip: {
          origin: trip.origin,
          destination: trip.destination,
          passengerName: trip.passengerName || trip.userName,
          estimatedPrice: trip.estimatedPrice || trip.price,
          mpSplitApplied: Boolean(trip.mpSplitApplied),
        },
      });
    }

    if (!paymentId) {
      return NextResponse.json({
        ok: true,
        paid: false,
        paymentStatus: trip.paymentStatus || 'awaiting_payment',
        trip: {
          origin: trip.origin,
          destination: trip.destination,
          passengerName: trip.passengerName || trip.userName,
          estimatedPrice: trip.estimatedPrice || trip.price,
          mpSplitApplied: Boolean(trip.mpSplitApplied),
        },
      });
    }

    // Construir lista de tokens a intentar: primero el del conductor si fue Split, luego el de la plataforma
    const candidateTokens: string[] = [];
    if (trip.driverId) {
      const driverMp = await getValidDriverMpToken(String(trip.driverId)).catch(() => null);
      if (driverMp?.accessToken) candidateTokens.push(driverMp.accessToken);
    }
    const platformToken = getMpTokenForBusinessUnit('travelcab');
    if (platformToken && !candidateTokens.includes(platformToken)) {
      candidateTokens.push(platformToken);
    }

    let mpPayment: any = null;
    for (const token of candidateTokens) {
      try {
        const res = await fetch(
          `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          mpPayment = await res.json();
          break;
        }
      } catch {
        // Probar siguiente token
      }
    }

    if (!mpPayment) {
      return NextResponse.json({
        ok: true,
        paid: false,
        paymentStatus: trip.paymentStatus || 'awaiting_payment',
      });
    }

    const mpStatus = String(mpPayment.status || '').toLowerCase();
    const expectedRefs = [tripId, `TCAB-${tripId}`, trip.externalReference].filter(Boolean);
    const matchesTrip = !mpPayment.external_reference || expectedRefs.includes(String(mpPayment.external_reference));

    if (mpStatus === 'approved' && matchesTrip) {
      const paymentMethodDetail =
        [mpPayment.payment_type_id, mpPayment.payment_method_id].filter(Boolean).join(' · ') ||
        'Mercado Pago';

      await adminAwareUpdateDoc('trips', tripId, {
        paymentStatus: 'paid',
        mpPaymentId: String(mpPayment.id || paymentId),
        paymentId: String(mpPayment.id || paymentId),
        mpPaymentMethodDetail: paymentMethodDetail,
        mpSplitConfirmed: Boolean(trip.mpSplitApplied),
        paidAt: Date.now(),
      }).catch((err) => {
        console.warn('[verify-trip-payment] Error actualizando trip:', err);
      });

      return NextResponse.json({
        ok: true,
        paid: true,
        paymentStatus: 'paid',
        paymentId: String(mpPayment.id || paymentId),
        paymentMethodDetail,
        trip: {
          origin: trip.origin,
          destination: trip.destination,
          passengerName: trip.passengerName || trip.userName,
          estimatedPrice: trip.estimatedPrice || trip.price,
          mpSplitApplied: Boolean(trip.mpSplitApplied),
        },
      });
    }

    return NextResponse.json({
      ok: true,
      paid: false,
      paymentStatus: mpStatus || trip.paymentStatus || 'awaiting_payment',
    });
  } catch (err: any) {
    console.error('[verify-trip-payment] Exception:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
