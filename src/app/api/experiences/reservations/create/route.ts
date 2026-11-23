import { NextRequest, NextResponse } from 'next/server';
import { adminAwareSetDoc, adminAwareUpdateDoc, adminAwareAddDoc } from '@/lib/firebase-admin';
import {
  buildNewReservationDocument,
  buildPublicReservationProjection,
  buildTrackingUrl,
  createTimelineEvent,
  normalizeReservationDoc,
  CreateReservationInput,
} from '@/lib/experience-reservations';

// POST /api/experiences/reservations/create
// Punto único y seguro para registrar reservas/compras de TravelApp Experience y Luna Viajera
// (resuelve el bloqueo de Firestore Rules para visitantes públicos y unifica el esquema + trazabilidad).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action: 'reserve' | 'pay_mercadopago' =
      body.action === 'pay_mercadopago' ? 'pay_mercadopago' : 'reserve';

    const tourTitle = String(body.tourTitle || '').trim();
    const passengerPhone = String(body.passengerPhone || '').trim();
    const pickupOrigin = String(body.pickupOrigin || '').trim();
    const paxCount = Math.max(1, Number(body.paxCount) || 1);
    const unitPrice = Math.max(0, Number(body.unitPrice) || 0);

    if (!tourTitle) {
      return NextResponse.json(
        { success: false, error: 'Falta seleccionar la excursión.' },
        { status: 400 }
      );
    }
    if (!passengerPhone) {
      return NextResponse.json(
        { success: false, error: 'Ingresá un teléfono / WhatsApp de contacto.' },
        { status: 400 }
      );
    }
    if (!pickupOrigin) {
      return NextResponse.json(
        { success: false, error: 'Indicá el hotel o punto de retiro (pick-up).' },
        { status: 400 }
      );
    }

    const input: CreateReservationInput = {
      businessUnit:
        body.businessUnit === 'lunaviajera'
          ? 'lunaviajera'
          : body.businessUnit === 'travelapp'
          ? 'travelapp'
          : 'experience_b2b',
      channel: body.channel || (body.businessUnit === 'lunaviajera' ? 'web_lunaviajera' : 'web_experience'),
      source: body.source,
      tourId: String(body.tourId || 'EXP-WEB'),
      tourTitle,
      destination: body.destination || 'Tucumán / NOA',
      productType: body.productType,
      departureDate: body.departureDate || '',
      departureTime: body.departureTime || '',
      paxCount,
      passengerNames: Array.isArray(body.passengerNames) ? body.passengerNames : [body.passengerName || 'Pasajero'],
      passengerPhone,
      passengerEmail: body.passengerEmail || '',
      passengerDni: body.passengerDni || '',
      pickupOrigin,
      originType: body.originType || 'hotel',
      roomNumber: body.roomNumber || '',
      unitPrice,
      currency: body.currency === 'USD' ? 'USD' : 'ARS',
      discountCode: body.discountCode || null,
      discountPercent: Number(body.discountPercent || 0),
      discountAmount: body.discountAmount !== undefined ? Number(body.discountAmount) : undefined,
      bookingMode:
        body.bookingMode ||
        (action === 'pay_mercadopago' ? 'buy_mercadopago' : 'time_to_pay'),
      requestedAdvance: body.requestedAdvance !== undefined ? Number(body.requestedAdvance) : undefined,
      paidAmountNow: 0,
      paymentMethod: action === 'pay_mercadopago' ? 'Mercado Pago Checkout Pro' : 'Time-to-Pay (Pendiente)',
      affiliateRef: body.affiliateRef || null,
      notes: body.notes || '',
      userId: body.userId || undefined,
    };

    const { reservationCode, trackingToken, ttl, docData } = buildNewReservationDocument(input);
    const baseOrigin =
      body.originUrl ||
      req.nextUrl?.origin ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://experience.travelapp.ar';
    const trackingUrl = buildTrackingUrl(baseOrigin, reservationCode, trackingToken);

    // 1. Persistir reserva normalizada en experience_reservations
    await adminAwareSetDoc('experience_reservations', reservationCode, docData, false);

    // 2. Persistir proyección pública sanitizada en experience_reservation_status (para /mi-reserva y /checkout/success)
    const normalized = normalizeReservationDoc(reservationCode, docData);
    const publicProjection = buildPublicReservationProjection(normalized);
    await adminAwareSetDoc('experience_reservation_status', reservationCode, publicProjection, false).catch((err) => {
      console.warn('[Create Reservation] No se pudo guardar proyección pública:', err);
    });

    // 3. Sincronizar contracted_trips para la App móvil "Mi Viaje" (no bloqueante)
    await adminAwareSetDoc(
      'contracted_trips',
      `trip_${reservationCode}`,
      {
        id: `trip_${reservationCode}`,
        reservationId: reservationCode,
        reservationCode,
        fileNumber: reservationCode,
        businessUnit: input.businessUnit,
        tourismVertical: input.businessUnit === 'travelapp' ? 'emisivo' : 'receptivo',
        type: 'EXCURSION_RECEPTIVA',
        title: tourTitle,
        tripTitle: tourTitle,
        destination: input.destination || 'Tucumán / NOA',
        departureDate: input.departureDate || '',
        pickupOrigin,
        passengerName: normalized.nombrePasajero,
        passengerPhone: normalized.telefonoPasajero,
        passengersList: normalized.passengersList,
        paxCount,
        payment: {
          totalAmount: normalized.financials.totalPrice,
          paidAmount: 0,
          balanceDue: normalized.financials.totalPrice,
          currency: normalized.financials.currency,
        },
        status: action === 'pay_mercadopago' ? 'pending_payment' : 'reserved_ttl',
        trackingUrl,
        createdAt: normalized.createdAt,
      },
      true
    ).catch((err) => {
      console.warn('[Create Reservation] Sync contracted_trips omitido:', err);
    });

    // 4. Registrar lead comercial en CRM (no bloqueante)
    await adminAwareAddDoc('leads', {
      name: normalized.nombrePasajero,
      phone: normalized.telefonoPasajero,
      email: normalized.emailPasajero || '',
      businessUnit: input.businessUnit === 'lunaviajera' ? 'Luna Viajera' : 'TravelApp Experience',
      source: normalized.source,
      interest: `${tourTitle} (${paxCount} pax · ${input.departureDate || 'fecha a conf.'})`,
      reservationCode,
      estimatedValue: normalized.financials.totalPrice,
      currency: normalized.financials.currency,
      status: action === 'pay_mercadopago' ? 'Checkout Iniciado' : 'Reserva Time-to-Pay',
      affiliateRef: input.affiliateRef || null,
      createdAt: normalized.createdAt,
    }).catch(() => {});

    // Si es solo "Reservar" (Time-to-Pay), devolvemos inmediatamente el comprobante y link de seguimiento
    if (action === 'reserve') {
      return NextResponse.json({
        success: true,
        reservationId: reservationCode,
        reservationCode,
        trackingToken,
        trackingUrl,
        expiresAt: ttl.deadlineIso,
        timeToPayPolicy: ttl.label,
        totalPrice: normalized.financials.totalPrice,
        currency: normalized.financials.currency,
      });
    }

    // 5. Si es "Pagar con Mercado Pago", crear preferencia Checkout Pro en el mismo paso
    const amountToCharge =
      input.bookingMode === 'sena_30_mp'
        ? Math.max(1, normalized.financials.requestedAdvance || Math.round(normalized.financials.totalPrice * 0.3))
        : Math.max(1, normalized.financials.totalPrice);

    const platformAccessToken = process.env.MP_ACCESS_TOKEN;
    const isProduction = process.env.NODE_ENV === 'production';
    const notificationOrigin = process.env.NEXT_PUBLIC_APP_URL || baseOrigin;

    const successUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/success?file=${encodeURIComponent(
      reservationCode
    )}&t=${encodeURIComponent(trackingToken)}&type=${
      input.businessUnit === 'lunaviajera' ? 'lunaviajera' : 'experience'
    }&amount=${amountToCharge}`;
    const pendingUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/pending?file=${encodeURIComponent(
      reservationCode
    )}&t=${encodeURIComponent(trackingToken)}&amount=${amountToCharge}`;
    const failureUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/failure?file=${encodeURIComponent(
      reservationCode
    )}&t=${encodeURIComponent(trackingToken)}&amount=${amountToCharge}`;

    if (platformAccessToken && !platformAccessToken.includes('TU_ACCESS_TOKEN')) {
      const mpPayload: Record<string, any> = {
        items: [
          {
            id: reservationCode,
            title:
              input.businessUnit === 'lunaviajera'
                ? `Luna Viajera: ${tourTitle}`
                : `${tourTitle} (${paxCount} pax)`,
            description: `${tourTitle} · ${paxCount} pax · Retiro: ${pickupOrigin}${
              input.bookingMode === 'sena_30_mp' ? ' · Seña 30%' : ''
            }`.slice(0, 250),
            unit_price: amountToCharge,
            quantity: 1,
            currency_id: normalized.financials.currency === 'USD' ? 'USD' : 'ARS',
          },
        ],
        payer: {
          name: normalized.nombrePasajero,
          email: normalized.emailPasajero || 'pagos@travelapp.ar',
        },
        back_urls: {
          success: successUrl,
          pending: pendingUrl,
          failure: failureUrl,
        },
        auto_return: 'approved',
        external_reference: reservationCode,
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
        const updatedTimeline = [
          ...normalized.timeline,
          createTimelineEvent({
            type: 'payment_initiated',
            title: `Checkout Mercado Pago iniciado ($${amountToCharge.toLocaleString('es-AR')} ${normalized.financials.currency})`,
            detail:
              input.bookingMode === 'sena_30_mp'
                ? `Seña 30% · Pref. ${mpData.id}`
                : `Pago total · Pref. ${mpData.id}`,
            actor: normalized.nombrePasajero,
            channel: input.channel,
            publicVisible: true,
          }),
        ];

        await adminAwareUpdateDoc('experience_reservations', reservationCode, {
          mpPreferenceId: mpData.id,
          mpCheckoutUrl: mpData.init_point,
          'financials.mpPreferenceId': mpData.id,
          'financials.mpCheckoutUrl': mpData.init_point,
          timeline: updatedTimeline,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});

        return NextResponse.json({
          success: true,
          reservationId: reservationCode,
          reservationCode,
          trackingToken,
          trackingUrl,
          expiresAt: ttl.deadlineIso,
          timeToPayPolicy: ttl.label,
          preferenceId: mpData.id,
          initPoint: mpData.init_point,
          checkoutUrl: mpData.init_point,
          amountToCharge,
          currency: normalized.financials.currency,
        });
      }

      const errText = await mpRes.text();
      console.error('[Create Reservation MP Error]:', mpRes.status, errText);
      if (isProduction) {
        return NextResponse.json(
          {
            success: false,
            reservationCode,
            trackingToken,
            trackingUrl,
            error:
              'Tu reserva quedó registrada, pero Mercado Pago rechazó generar el link en este momento. Podés reintentar desde tu enlace de reserva.',
          },
          { status: 502 }
        );
      }
    } else if (isProduction) {
      return NextResponse.json(
        {
          success: false,
          reservationCode,
          trackingToken,
          trackingUrl,
          error: 'MP_ACCESS_TOKEN no está configurado en producción.',
        },
        { status: 500 }
      );
    }

    // Fallback simulado solo en desarrollo local
    const simulatedUrl = `${baseOrigin.replace(/\/$/, '')}/checkout/mp-simulated-pay?amount=${amountToCharge}&tripId=${encodeURIComponent(
      reservationCode
    )}`;
    return NextResponse.json({
      success: true,
      reservationId: reservationCode,
      reservationCode,
      trackingToken,
      trackingUrl,
      expiresAt: ttl.deadlineIso,
      timeToPayPolicy: ttl.label,
      initPoint: simulatedUrl,
      checkoutUrl: simulatedUrl,
      isSimulated: true,
    });
  } catch (error: any) {
    console.error('[API /experiences/reservations/create] Error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Error al registrar la reserva.' },
      { status: 500 }
    );
  }
}
