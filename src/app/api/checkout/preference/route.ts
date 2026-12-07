import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import {
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import {
  buildPublicReservationProjection,
  normalizeReservationDoc,
} from '@/lib/experience-reservations';
import {
  getMpTokenForBusinessUnit,
  getValidDriverMpToken,
  signTripCheckoutSig,
} from '@/lib/mp-oauth';

function isSafeRedirectUrl(candidate: string | undefined, baseOrigin: string): boolean {
  if (!candidate) return false;
  if (candidate.startsWith('travelapp-client://')) return true;
  try {
    const parsed = new URL(candidate);
    const base = new URL(baseOrigin);
    return parsed.origin === base.origin;
  } catch {
    return false;
  }
}

// POST /api/checkout/preference
// Pasarela Oficial Unificada — Mercado Pago Checkout Pro (con verificación server-side de monto y titularidad)
export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json();
    const {
      amount,
      description,
      productName,
      productDescription,
      passengerEmail,
      buyer,
      tripId,
      businessUnit,
      externalPaymentId,
      reservationId,
      reservationPayload,
      callbackUrl,
    } = body;

    const isTravelCab =
      Boolean(tripId) || String(businessUnit || '').toLowerCase() === 'travelcab';
    const resolvedUnit = businessUnit || (isTravelCab ? 'travelcab' : 'experience');
    const platformAccessToken = getMpTokenForBusinessUnit(resolvedUnit);
    const isProduction = process.env.NODE_ENV === 'production';
    const baseOrigin = (
      req.nextUrl?.origin ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://travelapp.ar'
    ).replace(/\/+$/, '');

    let numAmount = 0;
    let resolvedDriverId = '';
    let tripData: any = null;
    let commissionPct = Number(process.env.MP_MARKETPLACE_FEE_PERCENTAGE || 15);

    if (isTravelCab) {
      if (!tripId) {
        return NextResponse.json(
          { error: 'tripId es requerido para pagos TravelCab.' },
          { status: 400 }
        );
      }

      const tripSnap = await adminAwareGetDoc('trips', String(tripId), authRes.idToken);
      if (!tripSnap.exists || !tripSnap.data()) {
        return NextResponse.json({ error: 'Viaje no encontrado.' }, { status: 404 });
      }
      tripData = tripSnap.data();

      const isTripPassenger =
        tripData.passengerId === authRes.user.uid || tripData.userId === authRes.user.uid;
      if (!isTripPassenger && !authRes.user.isAdmin) {
        return NextResponse.json(
          { error: 'No autorizado para abonar este viaje.' },
          { status: 403 }
        );
      }

      numAmount = Number(
        tripData.finalPrice || tripData.estimatedPrice || tripData.price || 0
      );
      if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
        return NextResponse.json(
          { error: 'El viaje no posee un importe válido en el servidor.' },
          { status: 400 }
        );
      }

      resolvedDriverId = String(tripData.driverId || '');
    } else {
      if (reservationId) {
        const resSnap = await adminAwareGetDoc(
          'experience_reservations',
          String(reservationId),
          authRes.idToken
        );
        if (!resSnap.exists || !resSnap.data()) {
          return NextResponse.json({ error: 'Reserva no encontrada.' }, { status: 404 });
        }
        const rData = resSnap.data();
        if (!authRes.user.isAdmin && rData.userId !== authRes.user.uid) {
          return NextResponse.json(
            { error: 'No autorizado para operar sobre esta reserva.' },
            { status: 403 }
          );
        }
        const norm = normalizeReservationDoc(String(reservationId), rData);
        const dueAmount = Number(norm.financials.balanceDue || norm.financials.totalPrice || 0);
        const requestedAmt = Number(amount || dueAmount);
        numAmount = authRes.user.isAdmin
          ? requestedAmt
          : Math.max(dueAmount, requestedAmt);
      } else {
        if (!authRes.user.isAdmin) {
          return NextResponse.json(
            { error: 'Solo operadores autorizados pueden crear preferencias libres.' },
            { status: 403 }
          );
        }
        numAmount = Number(amount);
      }

      if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
        return NextResponse.json({ error: 'Monto válido es requerido' }, { status: 400 });
      }
    }

    const resolvedExternalRef = String(
      isTravelCab && tripId
        ? `TCAB-${tripId}`
        : externalPaymentId || reservationId || `TAPP-${Date.now()}`
    );
    const resolvedTitle = String(
      productName || description || 'Servicio Ecosistema TravelApp'
    );
    const resolvedDescription = productDescription
      ? String(productDescription)
      : resolvedTitle;
    const resolvedEmail = String(
      buyer?.email || passengerEmail || authRes.user.email || 'pagos@travelapp.ar'
    );

    let activeAccessToken = platformAccessToken;
    let sellerOAuthConnected = false;
    let driverCollectorId: string | null = null;

    let pendingDriverDebt = 0;
    if (resolvedDriverId) {
      try {
        const [driverMp, driverSnap] = await Promise.all([
          getValidDriverMpToken(resolvedDriverId),
          adminAwareGetDoc('drivers', resolvedDriverId, authRes.idToken).catch(() => null),
        ]);
        if (
          driverMp.linked &&
          driverMp.accessToken &&
          driverMp.accessToken !== platformAccessToken
        ) {
          activeAccessToken = driverMp.accessToken;
          sellerOAuthConnected = true;
          driverCollectorId = driverMp.collectorId;
        }
        const rawBalance = Number(driverSnap?.exists ? driverSnap.data()?.currentCommissionBalance || 0 : 0);
        if (rawBalance < 0) {
          pendingDriverDebt = Math.abs(Math.round(rawBalance));
        }
      } catch (err) {
        console.warn('[MP Preference] No se pudo consultar token MP / saldo del conductor:', err);
      }
    }

    if (tripData) {
      try {
        let tariffData: any = null;
        if (
          typeof tripData.driverCommissionPct === 'number' &&
          tripData.driverCommissionPct >= 0
        ) {
          commissionPct = tripData.driverCommissionPct;
        } else {
          const category = tripData.category || 'estandar';
          const rawType = (tripData.serviceType || '').toLowerCase();
          let normalizedType = 'mu';
          if (
            rawType.includes('arc') ||
            rawType.includes('interurban') ||
            rawType.includes('compartido')
          ) {
            normalizedType = 'arc';
          } else if (
            rawType.includes('transfer') ||
            rawType.includes('traslado') ||
            rawType.includes('punto')
          ) {
            normalizedType = 'transfers';
          }
          const qSnap = await adminAwareGetDocs('tariffs', {
            where: [
              ['type', '==', normalizedType],
              ['category', '==', category],
              ['isActive', '==', true],
            ],
            limit: 1,
          });
          if (!qSnap.empty) {
            tariffData = qSnap.docs[0].data();
          } else {
            const tariffDoc = await adminAwareGetDoc('tariffs', 'mu_active').catch(() => null);
            if (tariffDoc?.exists && tariffDoc.data()) tariffData = tariffDoc.data();
          }
          if (tariffData) {
            commissionPct =
              tariffData.commissionRate ??
              tariffData.commissionRatePct ??
              tariffData.electronicPaymentFee ??
              commissionPct;
          }
        }
      } catch (err) {
        console.warn('[MP Preference] Fallback comisión:', err);
      }
    }

    const maxAllowedFee = Math.max(0, numAmount - 1);
    const baseCommissionFee =
      sellerOAuthConnected && commissionPct > 0
        ? Math.min(maxAllowedFee, Math.round(numAmount * (commissionPct / 100)))
        : 0;
    const debtRecovered =
      sellerOAuthConnected && pendingDriverDebt > 0
        ? Math.max(0, Math.min(pendingDriverDebt, maxAllowedFee - baseCommissionFee))
        : 0;
    const marketplaceFee = sellerOAuthConnected ? baseCommissionFee + debtRecovered : 0;

    const tripSig = isTravelCab && tripId ? signTripCheckoutSig(String(tripId)) : '';
    const safeCustomCallback = isSafeRedirectUrl(callbackUrl, baseOrigin)
      ? callbackUrl
      : undefined;

    const successUrl =
      safeCustomCallback ||
      (isTravelCab && tripId
        ? `${baseOrigin}/checkout/success?type=travelcab&tripId=${encodeURIComponent(
            String(tripId)
          )}&sig=${encodeURIComponent(tripSig)}`
        : `${baseOrigin}/checkout/success?file=${encodeURIComponent(resolvedExternalRef)}`);

    const pendingUrl =
      isTravelCab && tripId
        ? `${baseOrigin}/checkout/pending?type=travelcab&tripId=${encodeURIComponent(String(tripId))}`
        : `${baseOrigin}/checkout/pending?file=${encodeURIComponent(resolvedExternalRef)}`;

    const failureUrl =
      isTravelCab && tripId
        ? `${baseOrigin}/checkout/failure?type=travelcab&tripId=${encodeURIComponent(String(tripId))}`
        : `${baseOrigin}/checkout/failure?file=${encodeURIComponent(resolvedExternalRef)}`;

    const notificationOrigin = (process.env.NEXT_PUBLIC_APP_URL || baseOrigin).replace(/\/+$/, '');

    if (activeAccessToken && !activeAccessToken.includes('TU_ACCESS_TOKEN')) {
      const preferencePayload: Record<string, any> = {
        items: [
          {
            id: resolvedExternalRef,
            title: resolvedTitle.slice(0, 250),
            description: resolvedDescription.slice(0, 250),
            unit_price: numAmount,
            quantity: 1,
            currency_id: 'ARS',
          },
        ],
        payer: {
          name: buyer?.name || undefined,
          email: resolvedEmail,
        },
        back_urls: {
          success: successUrl,
          pending: pendingUrl,
          failure: failureUrl,
        },
        auto_return: 'approved',
        external_reference: resolvedExternalRef,
        statement_descriptor: isTravelCab ? 'TRAVELCAB' : 'TRAVELAPP',
        metadata: {
          business_unit: resolvedUnit,
          trip_id: tripId ? String(tripId) : undefined,
          driver_id: resolvedDriverId || undefined,
          split_applied: sellerOAuthConnected,
          commission_pct: commissionPct,
          base_commission_fee: baseCommissionFee,
          debt_recovered: debtRecovered,
          marketplace_fee: marketplaceFee,
        },
      };

      if (!notificationOrigin.includes('localhost') && !notificationOrigin.includes('127.0.0.1')) {
        preferencePayload.notification_url = `${notificationOrigin}/api/webhooks/mercadopago`;
      }

      if (sellerOAuthConnected && marketplaceFee > 0) {
        preferencePayload.marketplace_fee = marketplaceFee;
      }

      const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAccessToken}`,
        },
        body: JSON.stringify(preferencePayload),
      });

      if (response.ok) {
        const mpData = await response.json();

        if (isTravelCab && tripId) {
          await adminAwareUpdateDoc(
            'trips',
            String(tripId),
            {
              externalReference: resolvedExternalRef,
              mpPreferenceId: mpData.id,
              mpCheckoutUrl: mpData.init_point,
              mpSplitApplied: sellerOAuthConnected,
              mpDriverCollectorId: driverCollectorId || null,
              mpCommissionPct: commissionPct,
              mpBaseCommissionFee: baseCommissionFee,
              mpDebtRecovered: debtRecovered,
              mpMarketplaceFee: marketplaceFee,
            }
          ).catch((tripErr) => {
            console.warn('[MP Preference] No se pudo actualizar metadata MP en trip:', tripErr);
          });
        }

        if (reservationPayload && resolvedExternalRef && !reservationId && authRes.user.isAdmin) {
          try {
            const payloadToSave = {
              ...reservationPayload,
              paymentGateway: 'MERCADOPAGO',
              mpPreferenceId: mpData.id,
              mpCheckoutUrl: mpData.init_point,
              paymentMethodUsed: 'Mercado Pago Checkout Pro',
              updatedAt: new Date().toISOString(),
            };
            await adminAwareSetDoc('experience_reservations', resolvedExternalRef, payloadToSave, true);
            const norm = normalizeReservationDoc(resolvedExternalRef, payloadToSave);
            await adminAwareSetDoc(
              'experience_reservation_status',
              norm.reservationCode,
              buildPublicReservationProjection(norm),
              true
            ).catch(() => {});
          } catch (dbErr) {
            console.warn('[MP Preference] No se pudo guardar respaldo de reserva en Firestore:', dbErr);
          }
        } else if (reservationId) {
          try {
            await adminAwareUpdateDoc(
              'experience_reservations',
              reservationId,
              {
                paymentGateway: 'MERCADOPAGO',
                mpPreferenceId: mpData.id,
                mpCheckoutUrl: mpData.init_point,
                'financials.mpPreferenceId': mpData.id,
                'financials.mpCheckoutUrl': mpData.init_point,
                paymentMethodUsed: 'Mercado Pago Checkout Pro',
                updatedAt: new Date().toISOString(),
              }
            );
          } catch (dbErr) {
            console.warn('[MP Preference] No se pudo actualizar reserva en Firestore:', dbErr);
          }
        }

        return NextResponse.json({
          success: true,
          preferenceId: mpData.id,
          initPoint: mpData.init_point,
          checkoutUrl: mpData.init_point,
          qrData: mpData.init_point,
          sandboxInitPoint: mpData.sandbox_init_point,
          externalPaymentId: resolvedExternalRef,
          splitApplied: sellerOAuthConnected,
          marketplaceFee,
          commissionPct,
        });
      } else {
        const errBody = await response.text();
        console.error('[Mercado Pago API Error]:', response.status, errBody);
        if (isProduction) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Mercado Pago rechazó la generación del link de pago. Verificá las credenciales productivas en Vercel.',
              mpStatus: response.status,
            },
            { status: 502 }
          );
        }
      }
    } else if (isProduction) {
      return NextResponse.json(
        {
          success: false,
          error: 'MP_ACCESS_TOKEN no está configurado en el servidor productivo.',
        },
        { status: 500 }
      );
    }

    const simulatedInitPoint = `${baseOrigin}/checkout/mp-simulated-pay?amount=${numAmount}&tripId=${encodeURIComponent(resolvedExternalRef)}`;
    return NextResponse.json({
      success: true,
      preferenceId: 'pref_sim_' + Date.now(),
      initPoint: simulatedInitPoint,
      checkoutUrl: simulatedInitPoint,
      qrData: simulatedInitPoint,
      sandboxInitPoint: simulatedInitPoint,
      isSimulated: true,
    });
  } catch (error: any) {
    console.error('[Create Preference Error]:', error);
    return NextResponse.json({ error: 'Internal Server Error', detail: error.message }, { status: 500 });
  }
}
