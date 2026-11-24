import { NextRequest, NextResponse } from 'next/server';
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
} from '@/lib/mp-oauth';

// POST /api/checkout/preference
// Pasarela Oficial Unificada — Mercado Pago Checkout Pro
// Soporta viajes TravelCab (con split OAuth 1:1 si el chofer vinculó cuenta MP, o cobro directo a TravelApp)
// y reservas directas de TravelApp Experience / Luna Viajera / TravelMarket / OTA / ERP.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      amount,
      description,
      productName,
      productDescription,
      passengerEmail,
      buyer,
      driverId,
      tripId,
      businessUnit,
      externalPaymentId,
      reservationId,
      reservationPayload,
      callbackUrl,
    } = body;

    const numAmount = Number(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json({ error: 'Monto válido es requerido' }, { status: 400 });
    }

    const isTravelCab = Boolean(tripId) || String(businessUnit || '').toLowerCase() === 'travelcab';
    const resolvedUnit = businessUnit || (isTravelCab ? 'travelcab' : 'experience');
    const platformAccessToken = getMpTokenForBusinessUnit(resolvedUnit);
    const isProduction = process.env.NODE_ENV === 'production';

    const resolvedExternalRef = String(
      externalPaymentId || (isTravelCab && tripId ? `TCAB-${tripId}` : tripId || reservationId || `TAPP-${Date.now()}`)
    );
    const resolvedTitle = String(productName || description || 'Servicio Ecosistema TravelApp');
    const resolvedDescription = productDescription ? String(productDescription) : resolvedTitle;
    const resolvedEmail = String(buyer?.email || passengerEmail || 'pagos@travelapp.ar');

    // Si es un viaje TravelCab con chofer que vinculó su propio MP OAuth token, aplicar Split 1:1.
    // Si cobra directamente la cuenta recaudadora de TravelApp, NO enviar marketplace_fee (MP rechaza marketplace_fee sobre el propio collector).
    let activeAccessToken = platformAccessToken;
    let sellerOAuthConnected = false;
    let driverCollectorId: string | null = null;
    let commissionPct = Number(process.env.MP_MARKETPLACE_FEE_PERCENTAGE || 15);

    if (driverId) {
      try {
        const driverMp = await getValidDriverMpToken(String(driverId));
        if (driverMp.linked && driverMp.accessToken && driverMp.accessToken !== platformAccessToken) {
          activeAccessToken = driverMp.accessToken;
          sellerOAuthConnected = true;
          driverCollectorId = driverMp.collectorId;
        }
      } catch (err) {
        console.warn('[MP Preference] No se pudo consultar token MP del conductor:', err);
      }
    }

    if (tripId) {
      try {
        let tariffData: any = null;
        const tripSnap = await adminAwareGetDoc('trips', String(tripId));
        if (tripSnap.exists && tripSnap.data()) {
          const tripVal = tripSnap.data();
          if (typeof tripVal.driverCommissionPct === 'number' && tripVal.driverCommissionPct >= 0) {
            commissionPct = tripVal.driverCommissionPct;
          } else {
            const category = tripVal.category || 'estandar';
            const rawType = (tripVal.serviceType || '').toLowerCase();
            let normalizedType = 'mu';
            if (rawType.includes('arc') || rawType.includes('interurban') || rawType.includes('compartido')) {
              normalizedType = 'arc';
            } else if (rawType.includes('transfer') || rawType.includes('traslado') || rawType.includes('punto')) {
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
            }
          }
        }
        if (!tariffData && !tripSnap.data()?.driverCommissionPct) {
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
      } catch (err) {
        console.warn('[MP Preference] Fallback comisión:', err);
      }
    }

    const marketplaceFee =
      sellerOAuthConnected && commissionPct > 0
        ? Math.max(0, Math.min(numAmount - 1, Math.round(numAmount * (commissionPct / 100))))
        : 0;

    const baseOrigin = (req.nextUrl?.origin || process.env.NEXT_PUBLIC_APP_URL || 'https://travelapp.ar').replace(/\/+$/, '');
    const successUrl =
      callbackUrl ||
      (isTravelCab && tripId
        ? `${baseOrigin}/checkout/success?type=travelcab&tripId=${encodeURIComponent(String(tripId))}&amount=${numAmount}`
        : `${baseOrigin}/checkout/success?file=${encodeURIComponent(resolvedExternalRef)}&amount=${numAmount}`);
    const pendingUrl = isTravelCab && tripId
      ? `${baseOrigin}/checkout/pending?type=travelcab&tripId=${encodeURIComponent(String(tripId))}`
      : `${baseOrigin}/checkout/pending?file=${encodeURIComponent(resolvedExternalRef)}`;
    const failureUrl = isTravelCab && tripId
      ? `${baseOrigin}/checkout/failure?type=travelcab&tripId=${encodeURIComponent(String(tripId))}`
      : `${baseOrigin}/checkout/failure?file=${encodeURIComponent(resolvedExternalRef)}`;
    const notificationOrigin = (process.env.NEXT_PUBLIC_APP_URL || baseOrigin).replace(/\/+$/, '');

    if (activeAccessToken && !activeAccessToken.includes('TU_ACCESS_TOKEN')) {
      // Mercado Pago Argentina procesa Checkout Pro en ARS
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
          driver_id: driverId ? String(driverId) : undefined,
          split_applied: sellerOAuthConnected,
          commission_pct: commissionPct,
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

        // Guardar trazabilidad en el viaje de TravelCab
        if (isTravelCab && tripId) {
          await adminAwareUpdateDoc('trips', String(tripId), {
            externalReference: resolvedExternalRef,
            mpPreferenceId: mpData.id,
            mpCheckoutUrl: mpData.init_point,
            mpSplitApplied: sellerOAuthConnected,
            mpDriverCollectorId: driverCollectorId || null,
            mpCommissionPct: commissionPct,
            mpMarketplaceFee: marketplaceFee,
          }).catch((tripErr) => {
            console.warn('[MP Preference] No se pudo actualizar metadata MP en trip:', tripErr);
          });
        }

        // Sincronizar reserva de experiencia si fue enviada desde el catálogo o ERP
        if (reservationPayload && resolvedExternalRef && !reservationId) {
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
            await adminAwareUpdateDoc('experience_reservations', reservationId, {
              paymentGateway: 'MERCADOPAGO',
              mpPreferenceId: mpData.id,
              mpCheckoutUrl: mpData.init_point,
              'financials.mpPreferenceId': mpData.id,
              'financials.mpCheckoutUrl': mpData.init_point,
              paymentMethodUsed: 'Mercado Pago Checkout Pro',
              updatedAt: new Date().toISOString(),
            });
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
              error: 'Mercado Pago rechazó la generación del link de pago. Verificá las credenciales productivas en Vercel.',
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

    // Fallback simulado ÚNICAMENTE permitido en desarrollo local (bloqueado en producción)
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
