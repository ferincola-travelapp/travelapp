import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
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

function normalizeCanonicalOrigin(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://www.travelapp.ar';
  try {
    const parsed = new URL(cleaned);
    if (parsed.hostname === 'travelapp.ar') {
      parsed.hostname = 'www.travelapp.ar';
    }
    return parsed.origin;
  } catch {
    return cleaned === 'https://travelapp.ar' ? 'https://www.travelapp.ar' : cleaned;
  }
}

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
    const baseOrigin = normalizeCanonicalOrigin(
      req.nextUrl?.origin || process.env.NEXT_PUBLIC_APP_URL || 'https://www.travelapp.ar'
    );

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
    let tariffElectronicFeePct = 0;
    let customDriverOverride = false;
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
        const dData = driverSnap?.exists ? driverSnap.data() : null;
        const rawBalance = Number(dData?.currentCommissionBalance || 0);
        if (rawBalance < 0) {
          pendingDriverDebt = Math.abs(Math.round(rawBalance));
        }
        if (dData?.useCustomCommission === true && typeof dData?.commissionPct === 'number') {
          commissionPct = Number(dData.commissionPct);
          customDriverOverride = true;
        }
      } catch (err) {
        console.warn('[MP Preference] No se pudo consultar token MP / saldo del conductor:', err);
      }
    }

    if (tripData) {
      try {
        const category = String(tripData.category || tripData.serviceType || 'estandar');
        const rawType = String(tripData.serviceCategory || tripData.serviceType || '').toLowerCase();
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

        // Prioridad 1: Tarifario activo por categoría y modalidad en Dashboard (salvo excepción expresa del chofer)
        let tariffData: any = null;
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
          const allTypeSnap = await adminAwareGetDocs('tariffs', {
            where: [
              ['type', '==', normalizedType],
              ['isActive', '==', true],
            ],
            limit: 10,
          }).catch(() => null);
          const normCat = category.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          const matched = allTypeSnap?.docs.find((d) => {
            const c = String(d.data()?.category || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
            return c === normCat;
          });
          if (matched) {
            tariffData = matched.data();
          } else {
            const tariffDoc = await adminAwareGetDoc('tariffs', 'mu_active').catch(() => null);
            if (tariffDoc?.exists && tariffDoc.data()) tariffData = tariffDoc.data();
          }
        }

        if (tariffData) {
          tariffElectronicFeePct = Number(tariffData.electronicPaymentFee || 0);
          if (!customDriverOverride && typeof tariffData.commissionRate === 'number') {
            commissionPct = Number(tariffData.commissionRate);
          } else if (!customDriverOverride && typeof tariffData.commissionRatePct === 'number') {
            commissionPct = Number(tariffData.commissionRatePct);
          }
        } else if (
          !customDriverOverride &&
          typeof tripData.driverCommissionPct === 'number' &&
          tripData.driverCommissionPct >= 0
        ) {
          commissionPct = Number(tripData.driverCommissionPct);
        }
      } catch (err) {
        console.warn('[MP Preference] Fallback comisión:', err);
      }
    }

    // Comisión calculada sobre tarifa NETA sin recargo digital (para que el % digital cubra el costo MP)
    const debtInTrip = Math.max(0, Number(tripData?.debtIncludedArs || 0));
    const fareOnlyAmount = Math.max(0, numAmount - debtInTrip);
    const effectiveFeePct = Number(tripData?.digitalFeePct ?? tariffElectronicFeePct ?? 0);
    const explicitNetBase = Number(tripData?.commissionBaseFare || tripData?.baseNetFare || 0);
    const commissionBaseAmount =
      explicitNetBase > 0
        ? explicitNetBase
        : effectiveFeePct > 0 && fareOnlyAmount > 0
        ? Math.round(fareOnlyAmount / (1 + effectiveFeePct / 100))
        : fareOnlyAmount || numAmount;

    const maxAllowedFee = Math.max(0, numAmount - 1);
    const baseCommissionFee =
      sellerOAuthConnected && commissionPct > 0
        ? Math.min(maxAllowedFee, Math.round(commissionBaseAmount * (commissionPct / 100)))
        : 0;
    const debtRecovered =
      sellerOAuthConnected && (pendingDriverDebt > 0 || debtInTrip > 0)
        ? Math.max(0, Math.min(pendingDriverDebt + debtInTrip, maxAllowedFee - baseCommissionFee))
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

    const notificationOrigin = normalizeCanonicalOrigin(
      process.env.NEXT_PUBLIC_APP_URL || baseOrigin
    );

    let effectiveCommissionPct = commissionPct;
    let effectiveBaseFee = baseCommissionFee;
    let effectiveDebtRecovered = debtRecovered;
    let effectiveMarketplaceFee = marketplaceFee;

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
            category_id: 'services',
          },
        ],
        payer: {
          name: buyer?.name || undefined,
          surname: buyer?.surname || undefined,
          email: resolvedEmail,
        },
        back_urls: {
          success: successUrl,
          pending: pendingUrl,
          failure: failureUrl,
        },
        auto_return: 'approved',
        ...(isTravelCab
          ? {
              binary_mode: true,
              payment_methods: {
                excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
              },
            }
          : {}),
        external_reference: resolvedExternalRef,
        statement_descriptor: isTravelCab ? 'TRAVELCAB' : 'TRAVELAPP',
        metadata: {
          business_unit: resolvedUnit,
          trip_id: tripId ? String(tripId) : undefined,
          driver_id: resolvedDriverId || undefined,
          split_applied: sellerOAuthConnected,
          commission_pct: effectiveCommissionPct,
          base_commission_fee: effectiveBaseFee,
          debt_recovered: effectiveDebtRecovered,
          marketplace_fee: effectiveMarketplaceFee,
        },
      };

      if (!notificationOrigin.includes('localhost') && !notificationOrigin.includes('127.0.0.1')) {
        preferencePayload.notification_url = `${notificationOrigin}/api/webhooks/mercadopago`;
      }

      if (sellerOAuthConnected && effectiveMarketplaceFee > 0) {
        preferencePayload.marketplace_fee = effectiveMarketplaceFee;
      }

      let response = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': crypto.randomUUID(),
          Authorization: `Bearer ${activeAccessToken}`,
        },
        body: JSON.stringify(preferencePayload),
      });

      // Red de seguridad: si el token OAuth del chofer venció o fue revocado en MP,
      // reintentar automáticamente por la cuenta oficial de TravelApp sin Split para no frenar al pasajero.
      if (
        !response.ok &&
        sellerOAuthConnected &&
        platformAccessToken &&
        !platformAccessToken.includes('TU_ACCESS_TOKEN')
      ) {
        const driverErrText = await response.text().catch(() => '');
        console.warn(
          `[MP Preference] Falló token OAuth del conductor ${resolvedDriverId} (HTTP ${response.status}). Activando fallback a cuenta TravelApp sin Split:`,
          driverErrText.slice(0, 300)
        );
        if ((response.status === 401 || response.status === 403) && resolvedDriverId) {
          adminAwareUpdateDoc('drivers', resolvedDriverId, {
            mpStatus: 'reconnect_required',
            updatedAt: Date.now(),
          }).catch(() => {});
        }

        sellerOAuthConnected = false;
        driverCollectorId = null;
        effectiveBaseFee = 0;
        effectiveDebtRecovered = 0;
        effectiveMarketplaceFee = 0;
        delete preferencePayload.marketplace_fee;
        preferencePayload.metadata = {
          ...preferencePayload.metadata,
          split_applied: false,
          base_commission_fee: 0,
          debt_recovered: 0,
          marketplace_fee: 0,
          fallback_reason: 'driver_oauth_error',
        };

        response = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${platformAccessToken}`,
          },
          body: JSON.stringify(preferencePayload),
        });
      }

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
              mpCommissionPct: effectiveCommissionPct,
              mpBaseCommissionFee: effectiveBaseFee,
              mpDebtRecovered: effectiveDebtRecovered,
              mpMarketplaceFee: effectiveMarketplaceFee,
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
          marketplaceFee: effectiveMarketplaceFee,
          commissionPct: effectiveCommissionPct,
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
