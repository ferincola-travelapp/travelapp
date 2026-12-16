import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import {
  adminAwareGetDoc,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import {
  getMpTokenForBusinessUnit,
  getValidDriverMpToken,
  verifyTripCheckoutSig,
} from '@/lib/mp-oauth';
import { issueAndSendTripReceipt } from '@/lib/receipt-mailer';

// GET /api/checkout/verify-trip-payment?tripId=...&payment_id=...&sig=...
// Requiere Bearer token del participante/admin O firma HMAC ?sig= generada al crear la preferencia.
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const tripId = (url.searchParams.get('tripId') || '').trim();
    const paymentId = (
      url.searchParams.get('payment_id') ||
      url.searchParams.get('collection_id') ||
      ''
    ).trim();
    const sig = url.searchParams.get('sig');

    if (!tripId) {
      return NextResponse.json({ ok: false, error: 'tripId requerido' }, { status: 400 });
    }

    const hasValidSig = verifyTripCheckoutSig(tripId, sig);
    let callerUid: string | null = null;
    let callerIsAdmin = false;
    let bearerToken: string | undefined;

    if (!hasValidSig) {
      const authRes = await requireAuth(req);
      if (authRes.error) return authRes.error;
      callerUid = authRes.user.uid;
      callerIsAdmin = authRes.user.isAdmin;
      bearerToken = authRes.idToken;
    }

    const tripSnap = await adminAwareGetDoc('trips', tripId, bearerToken).catch(() => null);
    if (!tripSnap?.exists || !tripSnap.data()) {
      return NextResponse.json({ ok: false, error: 'Viaje no encontrado' }, { status: 404 });
    }

    const trip = tripSnap.data();

    if (!hasValidSig && !callerIsAdmin) {
      const isParticipant =
        trip.passengerId === callerUid ||
        trip.userId === callerUid ||
        trip.driverId === callerUid;
      if (!isParticipant) {
        return NextResponse.json(
          { ok: false, error: 'No autorizado para consultar este viaje.' },
          { status: 403 }
        );
      }
    }

    const expectedFare = Number(trip.finalPrice || trip.estimatedPrice || trip.price || 0);
    const publicTripPayload = {
      origin: trip.origin,
      destination: trip.destination,
      passengerName: trip.passengerName || trip.userName,
      estimatedPrice: expectedFare,
      price: expectedFare,
      mpSplitApplied: Boolean(trip.mpSplitApplied),
    };

    if (trip.paymentStatus === 'paid') {
      return NextResponse.json({
        ok: true,
        paid: true,
        paymentStatus: 'paid',
        paymentId: trip.mpPaymentId || trip.paymentId || paymentId,
        trip: publicTripPayload,
      });
    }

    if (!paymentId) {
      return NextResponse.json({
        ok: true,
        paid: false,
        paymentStatus: trip.paymentStatus || 'awaiting_payment',
        trip: publicTripPayload,
      });
    }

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
        trip: publicTripPayload,
      });
    }

    const mpIdStr = String(mpPayment.id || paymentId);
    const mpStatus = String(mpPayment.status || '').toLowerCase();
    const mpExtRef = String(mpPayment.external_reference || '').trim();
    const expectedRefs = [tripId, `TCAB-${tripId}`, trip.externalReference].filter(Boolean);
    const matchesTrip = Boolean(mpExtRef) && expectedRefs.includes(mpExtRef);
    const paidAmount = Number(mpPayment.transaction_amount || 0);
    const amountOk = expectedFare <= 0 || paidAmount >= expectedFare * 0.99;

    const usedSnap = await adminAwareGetDoc('used_mp_payments', mpIdStr).catch(() => null);
    const reusedElsewhere = Boolean(
      usedSnap?.exists && usedSnap.data()?.tripId && usedSnap.data()?.tripId !== tripId
    );

    if (mpStatus === 'approved' && matchesTrip && amountOk && !reusedElsewhere) {
      const paymentMethodDetail =
        [mpPayment.payment_type_id, mpPayment.payment_method_id].filter(Boolean).join(' · ') ||
        'Mercado Pago';

      await adminAwareSetDoc(
        'used_mp_payments',
        mpIdStr,
        {
          paymentId: mpIdStr,
          kind: 'travelcab_trip',
          tripId,
          amount: paidAmount,
          recordedAt: Date.now(),
        },
        true
      ).catch(() => {});

      const alreadyPaidTrip =
        trip.paymentStatus === 'paid' && String(trip.mpPaymentId || '') === mpIdStr;

      const nowVerifyTs = Date.now();
      await adminAwareUpdateDoc('trips', tripId, {
        ...(trip.channel === 'window_qr'
          ? {
              status: 'completed',
              completedAt: trip.completedAt || nowVerifyTs,
            }
          : {}),
        paymentStatus: 'paid',
        mpPaymentId: mpIdStr,
        paymentId: mpIdStr,
        mpPaymentMethodDetail: paymentMethodDetail,
        mpSplitConfirmed: Boolean(trip.mpSplitApplied),
        paidAt: nowVerifyTs,
      }).catch((err) => {
        console.warn('[verify-trip-payment] Error actualizando trip:', err);
      });

      if (
        !alreadyPaidTrip &&
        trip.channel === 'window_qr' &&
        String(trip.passengerEmail || '').includes('@')
      ) {
        issueAndSendTripReceipt({
          tripId,
          passengerEmail: String(trip.passengerEmail),
          passengerName: String(trip.passengerName || 'Pasajero TravelCab'),
          amount: Number(paidAmount || expectedFare || 0),
          origin: String(trip.origin || 'Pago QR en Unidad TravelCab'),
          destination: String(trip.destination || 'Cobro Directo Ventanilla'),
          driverName: String(trip.driverName || 'Conductor Oficial TravelCab'),
          vehiclePlate: String(trip.vehiclePlate || ''),
          paymentMethod: `Mercado Pago (${paymentMethodDetail})`,
        }).catch((mailErr) => {
          console.warn('[verify-trip-payment] No se pudo emitir comprobante QR:', mailErr);
        });
      }

      if (!alreadyPaidTrip) {
        const feeAmount = Number(
          trip.mpMarketplaceFee ||
            mpPayment?.fee_details?.find((f: any) => f.type === 'application_fee')?.amount ||
            0
        );
        const nowTs = Date.now();
        const nowIso = new Date(nowTs).toISOString();
        await adminAwareSetDoc(
          'cash_movements',
          `mp_trip_${mpIdStr}`,
          {
            branchId: '3',
            branchName: 'TravelCab Movilidad',
            businessUnit: 'TravelCab',
            autoSourceKey: 'travelcab',
            type: 'ingreso',
            concept: trip.mpSplitApplied
              ? `Comisión Split Viaje ${tripId}`
              : `Cobro Viaje TravelCab ${tripId}`,
            category: trip.mpSplitApplied
              ? 'Comisión Viaje TravelCab (Mercado Pago Split)'
              : 'Cobro Viaje TravelCab (Mercado Pago)',
            description: `Viaje ${tripId} · ${paymentMethodDetail}`,
            amount: trip.mpSplitApplied && feeAmount > 0 ? feeAmount : paidAmount,
            grossAmount: paidAmount,
            currency: 'ARS',
            source: 'mercadopago_ipn',
            paymentId: mpIdStr,
            tripId,
            driverId: trip.driverId || null,
            date: nowIso,
            registeredAt: nowIso,
            timestamp: nowTs,
          },
          true
        ).catch(() => {});
      }

      return NextResponse.json({
        ok: true,
        paid: true,
        paymentStatus: 'paid',
        paymentId: mpIdStr,
        paymentMethodDetail,
        trip: publicTripPayload,
      });
    }

    return NextResponse.json({
      ok: true,
      paid: false,
      paymentStatus: mpStatus || trip.paymentStatus || 'awaiting_payment',
      trip: publicTripPayload,
    });
  } catch (err: any) {
    console.error('[verify-trip-payment] Exception:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
