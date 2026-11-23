import { NextRequest, NextResponse } from 'next/server';
import { adminAwareGetDoc, adminAwareUpdateDoc } from '@/lib/firebase-admin';
import {
  buildPublicReservationProjection,
  createTimelineEvent,
  normalizeReservationDoc,
  PublicReservationProjection,
} from '@/lib/experience-reservations';

// POST /api/experiences/reservations/public-pay-link
// Genera un link de Mercado Pago Checkout Pro para que el pasajero pague su reserva pendiente o saldo desde /mi-reserva.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = String(body.code || '').trim().toUpperCase();
    const token = String(body.token || body.t || '').trim().toUpperCase();
    const phoneLast4 = String(body.phoneLast4 || '').replace(/\D/g, '').slice(-4);

    if (!code) {
      return NextResponse.json({ success: false, error: 'Código de reserva requerido.' }, { status: 400 });
    }

    let projection: PublicReservationProjection | null = null;
    try {
      const projSnap = await adminAwareGetDoc('experience_reservation_status', code);
      if (projSnap.exists && projSnap.data()) {
        projection = projSnap.data() as PublicReservationProjection;
      }
    } catch {
      // Fallback
    }

    if (!projection) {
      try {
        const resSnap = await adminAwareGetDoc('experience_reservations', code);
        if (resSnap.exists && resSnap.data()) {
          projection = buildPublicReservationProjection(normalizeReservationDoc(resSnap.id, resSnap.data()));
        }
      } catch {
        // Fallback
      }
    }

    if (!projection) {
      return NextResponse.json({ success: false, error: 'Reserva no encontrada.' }, { status: 404 });
    }

    const tokenMatches = Boolean(
      token && projection.trackingToken && token === projection.trackingToken.toUpperCase()
    );
    const phoneMatches = Boolean(
      phoneLast4.length === 4 && projection.phoneLast4 && phoneLast4 === projection.phoneLast4
    );
    if (!tokenMatches && !phoneMatches) {
      return NextResponse.json({ success: false, error: 'Verificación inválida.' }, { status: 403 });
    }

    if (projection.estado === 'Cancelada') {
      return NextResponse.json(
        { success: false, error: 'Esta reserva se encuentra cancelada.' },
        { status: 400 }
      );
    }

    const amountToPay =
      projection.paidAmount === 0 &&
      projection.requestedAdvance > 0 &&
      projection.requestedAdvance < projection.balanceDue
        ? projection.requestedAdvance
        : projection.balanceDue;

    if (!amountToPay || amountToPay <= 0) {
      return NextResponse.json(
        { success: false, error: 'Esta reserva ya se encuentra saldada al 100%.' },
        { status: 400 }
      );
    }

    const platformAccessToken = process.env.MP_ACCESS_TOKEN;
    const isProduction = process.env.NODE_ENV === 'production';
    const baseOrigin =
      body.originUrl ||
      req.nextUrl?.origin ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://experience.travelapp.ar';
    const notificationOrigin = process.env.NEXT_PUBLIC_APP_URL || baseOrigin;

    const tokenQuery = projection.trackingToken
      ? `&t=${encodeURIComponent(projection.trackingToken)}`
      : '';
    const successUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/success?file=${encodeURIComponent(
      code
    )}${tokenQuery}&type=${projection.businessUnit === 'lunaviajera' ? 'lunaviajera' : 'experience'}&amount=${amountToPay}`;
    const pendingUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/pending?file=${encodeURIComponent(
      code
    )}${tokenQuery}&amount=${amountToPay}`;
    const failureUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/failure?file=${encodeURIComponent(
      code
    )}${tokenQuery}&amount=${amountToPay}`;

    if (platformAccessToken && !platformAccessToken.includes('TU_ACCESS_TOKEN')) {
      const mpPayload: Record<string, any> = {
        items: [
          {
            id: code,
            title: `${projection.tourTitle} (${code})`,
            description:
              projection.paidAmount > 0
                ? `Saldo pendiente reserva ${code}`
                : `Confirmación reserva ${code} (${projection.paxCount} pax)`,
            unit_price: amountToPay,
            quantity: 1,
            currency_id: projection.currency === 'USD' ? 'USD' : 'ARS',
          },
        ],
        payer: {
          email: 'pagos@travelapp.ar',
        },
        back_urls: {
          success: successUrl,
          pending: pendingUrl,
          failure: failureUrl,
        },
        auto_return: 'approved',
        external_reference: code,
        statement_descriptor: 'TRAVELAPP',
      };

      if (!notificationOrigin.includes('localhost') && !notificationOrigin.includes('127.0.0.1')) {
        mpPayload.notification_url = `${notificationOrigin.replace(/\/$/, '')}/api/webhooks/mercadopago`;
      }

      const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${platformAccessToken}`,
        },
        body: JSON.stringify(mpPayload),
      });

      if (mpRes.ok) {
        const mpData = await mpRes.json();

        // Intentar registrar en timeline (mejor esfuerzo)
        try {
          const resSnap = await adminAwareGetDoc('experience_reservations', code);
          if (resSnap.exists && resSnap.data()) {
            const raw = resSnap.data();
            const existingTimeline = Array.isArray(raw.timeline) ? raw.timeline : [];
            await adminAwareUpdateDoc('experience_reservations', code, {
              mpPreferenceId: mpData.id,
              mpCheckoutUrl: mpData.init_point,
              'financials.mpPreferenceId': mpData.id,
              'financials.mpCheckoutUrl': mpData.init_point,
              timeline: [
                ...existingTimeline,
                createTimelineEvent({
                  type: 'payment_initiated',
                  title: `Pasajero generó enlace de pago ($${amountToPay.toLocaleString('es-AR')} ${projection.currency})`,
                  detail: `Desde portal /mi-reserva · Pref. ${mpData.id}`,
                  actor: 'Pasajero (Portal Web)',
                  channel: 'mi_reserva',
                  publicVisible: true,
                }),
              ],
              updatedAt: new Date().toISOString(),
            });
          }
        } catch {
          // Non-blocking
        }

        return NextResponse.json({
          success: true,
          checkoutUrl: mpData.init_point,
          initPoint: mpData.init_point,
          amount: amountToPay,
          currency: projection.currency,
        });
      }

      if (isProduction) {
        return NextResponse.json(
          { success: false, error: 'Mercado Pago no pudo generar el link de pago en este momento.' },
          { status: 502 }
        );
      }
    } else if (isProduction) {
      return NextResponse.json(
        { success: false, error: 'MP_ACCESS_TOKEN no está configurado.' },
        { status: 500 }
      );
    }

    const simulatedUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/mp-simulated-pay?amount=${amountToPay}&tripId=${encodeURIComponent(
      code
    )}`;
    return NextResponse.json({
      success: true,
      checkoutUrl: simulatedUrl,
      initPoint: simulatedUrl,
      amount: amountToPay,
      currency: projection.currency,
      isSimulated: true,
    });
  } catch (error: any) {
    console.error('[API /experiences/reservations/public-pay-link] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error generando el link de pago.' },
      { status: 500 }
    );
  }
}
