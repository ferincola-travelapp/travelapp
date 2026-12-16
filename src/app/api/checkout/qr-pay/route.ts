import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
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

function extractPublicDriverInfo(driverId: string, pubData: any, drvData: any) {
  const d = drvData || {};
  const pub = pubData || {};
  const firstVehicle = Array.isArray(d.vehicles) && d.vehicles.length > 0 ? d.vehicles[0] : {};

  const fullName =
    pub.name ||
    d.name ||
    d.displayName ||
    `${d.firstName || ''} ${d.lastName || ''}`.trim() ||
    'Conductor Oficial TravelCab';

  const vehicleBrand =
    pub.vehicleBrand ||
    pub.vehicleModel ||
    `${firstVehicle.brand || d.vehicle?.make || ''} ${firstVehicle.model || d.vehicle?.model || ''}`.trim() ||
    d.activeVehicle?.brand ||
    d.vehicleModel ||
    'Vehículo Habilitado';

  const vehiclePlate = String(
    pub.vehiclePlate ||
      firstVehicle.plate ||
      d.activeVehicle?.plate ||
      d.vehicle?.licensePlate ||
      d.vehiclePlate ||
      ''
  ).toUpperCase();

  const vehicleColor =
    pub.vehicleColor ||
    firstVehicle.color ||
    d.activeVehicle?.color ||
    d.vehicle?.color ||
    '';

  const vehiclePhotoUrl =
    pub.vehiclePhotoUrl ||
    firstVehicle.photoFrontUrl ||
    d.photoFrontUrl ||
    d.vehiclePhotoUrl ||
    '';

  const photoUrl =
    pub.photoUrl ||
    pub.profilePhoto ||
    d.photoUrl ||
    d.profilePhoto ||
    '';

  const isActive =
    d.isSuspended !== true &&
    (['Activo', 'active', 'approved'].includes(String(d.status || '')) ||
      d.isApproved === true ||
      Boolean(pubData));

  const mpConnected = Boolean(
    (d.mpLinked || d.mercadoPagoLinked || d.mpDriverUserId) && d.mpStatus !== 'reconnect_required'
  );

  return {
    id: driverId,
    name: fullName,
    photoUrl,
    vehicleBrand,
    vehiclePlate,
    vehicleColor,
    vehiclePhotoUrl,
    rating: Number(pub.rating || d.rating || 4.9),
    isActive,
    mpConnected,
  };
}

// GET /api/checkout/qr-pay?driverId=...
// Devuelve tarjeta pública del conductor para cobrar por QR de ventanilla sin exponer PII ni tokens.
export async function GET(req: NextRequest) {
  try {
    const driverId = (req.nextUrl.searchParams.get('driverId') || '').trim();
    if (!driverId) {
      return NextResponse.json({ error: 'driverId requerido.' }, { status: 400 });
    }

    const [pubSnap, drvSnap] = await Promise.all([
      adminAwareGetDoc('drivers_public', driverId).catch(() => null),
      adminAwareGetDoc('drivers', driverId).catch(() => null),
    ]);

    const pubExists = Boolean(pubSnap?.exists && pubSnap.data());
    const drvExists = Boolean(drvSnap?.exists && drvSnap.data());
    if (!pubExists && !drvExists) {
      return NextResponse.json({ error: 'Conductor no encontrado.' }, { status: 404 });
    }

    const driver = extractPublicDriverInfo(
      driverId,
      pubExists ? pubSnap!.data() : null,
      drvExists ? drvSnap!.data() : null
    );

    return NextResponse.json({ success: true, driver });
  } catch (err: any) {
    console.error('[QR Pay GET Error]:', err);
    return NextResponse.json(
      { error: 'Error consultando información del conductor.' },
      { status: 500 }
    );
  }
}

// POST /api/checkout/qr-pay
// Genera preferencia de Mercado Pago Checkout Pro con Split automático 85%/15% para cobros QR en ventanilla.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const driverId = String(body?.driverId || '').trim();
    const numAmount = Math.round(Number(body?.amount || 0));
    const cleanName = String(body?.passengerName || '').trim().slice(0, 80);
    const cleanEmail = String(body?.passengerEmail || '').trim().toLowerCase().slice(0, 120);
    const cleanConcept = String(body?.concept || '').trim().slice(0, 120);

    if (!driverId) {
      return NextResponse.json({ error: 'driverId es requerido.' }, { status: 400 });
    }
    if (!numAmount || Number.isNaN(numAmount) || numAmount < 100 || numAmount > 500000) {
      return NextResponse.json(
        { error: 'Ingresá un importe válido entre $100 y $500.000 ARS.' },
        { status: 400 }
      );
    }

    const [pubSnap, drvSnap] = await Promise.all([
      adminAwareGetDoc('drivers_public', driverId).catch(() => null),
      adminAwareGetDoc('drivers', driverId).catch(() => null),
    ]);

    const pubData = pubSnap?.exists ? pubSnap.data() : null;
    const drvData = drvSnap?.exists ? drvSnap.data() : null;
    if (!pubData && !drvData) {
      return NextResponse.json({ error: 'Conductor no encontrado.' }, { status: 404 });
    }

    const driverInfo = extractPublicDriverInfo(driverId, pubData, drvData);
    if (!driverInfo.isActive) {
      return NextResponse.json(
        { error: 'Este conductor no se encuentra habilitado actualmente.' },
        { status: 400 }
      );
    }

    const platformAccessToken = getMpTokenForBusinessUnit('travelcab');
    if (!platformAccessToken || platformAccessToken.includes('TU_ACCESS_TOKEN')) {
      return NextResponse.json(
        { error: 'Pasarela Mercado Pago TravelCab no configurada en el servidor.' },
        { status: 503 }
      );
    }

    const tripId = `qr_${Date.now()}_${driverId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6)}`;
    const now = Date.now();
    const tripOrigin = cleanConcept || 'Pago QR en Unidad TravelCab';
    const tripDestination = 'Cobro Directo Ventanilla';

    await adminAwareSetDoc(
      'trips',
      tripId,
      {
        channel: 'window_qr',
        source: 'qr_window_pay',
        status: 'in_progress',
        paymentMethod: 'Mercado Pago',
        paymentStatus: 'awaiting_payment',
        driverId,
        driverName: driverInfo.name,
        vehiclePlate: driverInfo.vehiclePlate,
        vehicleModel: driverInfo.vehicleBrand,
        passengerName: cleanName || 'Pasajero TravelCab',
        passengerEmail: cleanEmail.includes('@') ? cleanEmail : '',
        origin: tripOrigin,
        destination: tripDestination,
        price: numAmount,
        estimatedPrice: numAmount,
        finalPrice: numAmount,
        serviceType: 'MU',
        category: 'estandar',
        createdAt: now,
        updatedAt: now,
      },
      true
    );

    let activeAccessToken = platformAccessToken;
    let sellerOAuthConnected = false;
    let driverCollectorId: string | null = null;
    let commissionPct = Number(process.env.MP_MARKETPLACE_FEE_PERCENTAGE || 15);
    let pendingDriverDebt = 0;

    try {
      const driverMp = await getValidDriverMpToken(driverId);
      if (
        driverMp.linked &&
        driverMp.accessToken &&
        driverMp.accessToken !== platformAccessToken
      ) {
        activeAccessToken = driverMp.accessToken;
        sellerOAuthConnected = true;
        driverCollectorId = driverMp.collectorId;
      }
      const rawBalance = Number(drvData?.currentCommissionBalance || 0);
      if (rawBalance < 0) {
        pendingDriverDebt = Math.abs(Math.round(rawBalance));
      }
    } catch (err) {
      console.warn('[QR Pay] No se pudo consultar OAuth MP del conductor:', err);
    }

    try {
      let tariffData: any = null;
      const qSnap = await adminAwareGetDocs('tariffs', {
        where: [
          ['type', '==', 'mu'],
          ['isActive', '==', true],
        ],
        limit: 1,
      }).catch(() => null);
      if (qSnap && !qSnap.empty) {
        tariffData = qSnap.docs[0].data();
      } else {
        const fallbackTariff = await adminAwareGetDoc('tariffs', 'mu_active').catch(() => null);
        if (fallbackTariff?.exists) tariffData = fallbackTariff.data();
      }
      if (tariffData) {
        commissionPct =
          tariffData.commissionRate ??
          tariffData.commissionRatePct ??
          tariffData.electronicPaymentFee ??
          commissionPct;
      }
    } catch {
      // Mantener commissionPct default
    }

    const maxAllowedFee = Math.max(0, numAmount - 1);
    let effectiveBaseFee =
      sellerOAuthConnected && commissionPct > 0
        ? Math.min(maxAllowedFee, Math.round(numAmount * (commissionPct / 100)))
        : 0;
    let effectiveDebtRecovered =
      sellerOAuthConnected && pendingDriverDebt > 0
        ? Math.max(0, Math.min(pendingDriverDebt, maxAllowedFee - effectiveBaseFee))
        : 0;
    let effectiveMarketplaceFee = sellerOAuthConnected
      ? effectiveBaseFee + effectiveDebtRecovered
      : 0;

    const baseOrigin = normalizeCanonicalOrigin(
      req.nextUrl?.origin || process.env.NEXT_PUBLIC_APP_URL || 'https://www.travelapp.ar'
    );
    const notificationOrigin = normalizeCanonicalOrigin(
      process.env.NEXT_PUBLIC_APP_URL || baseOrigin
    );
    const tripSig = signTripCheckoutSig(tripId);
    const resolvedExternalRef = `TCAB-${tripId}`;

    const preferencePayload: Record<string, any> = {
      items: [
        {
          id: resolvedExternalRef,
          title: `Viaje TravelCab · ${driverInfo.name}`.slice(0, 250),
          description: tripOrigin.slice(0, 250),
          unit_price: numAmount,
          quantity: 1,
          currency_id: 'ARS',
        },
      ],
      payer: {
        name: cleanName || undefined,
        email: cleanEmail.includes('@') ? cleanEmail : 'pagos@travelapp.ar',
      },
      back_urls: {
        success: `${baseOrigin}/pagar/${encodeURIComponent(driverId)}?status=success&tripId=${encodeURIComponent(tripId)}&sig=${encodeURIComponent(tripSig)}`,
        pending: `${baseOrigin}/pagar/${encodeURIComponent(driverId)}?status=pending&tripId=${encodeURIComponent(tripId)}&sig=${encodeURIComponent(tripSig)}`,
        failure: `${baseOrigin}/pagar/${encodeURIComponent(driverId)}?status=failure&tripId=${encodeURIComponent(tripId)}`,
      },
      auto_return: 'approved',
      binary_mode: true,
      payment_methods: {
        excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
      },
      external_reference: resolvedExternalRef,
      statement_descriptor: 'TRAVELCAB',
      metadata: {
        business_unit: 'travelcab',
        channel: 'window_qr',
        trip_id: tripId,
        driver_id: driverId,
        split_applied: sellerOAuthConnected,
        commission_pct: commissionPct,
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
        Authorization: `Bearer ${activeAccessToken}`,
      },
      body: JSON.stringify(preferencePayload),
    });

    if (!response.ok && sellerOAuthConnected) {
      const driverErrText = await response.text().catch(() => '');
      console.warn(
        `[QR Pay] Falló OAuth MP del conductor ${driverId} (HTTP ${response.status}):`,
        driverErrText.slice(0, 200)
      );
      if (response.status === 401 || response.status === 403) {
        adminAwareUpdateDoc('drivers', driverId, {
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

    if (!response.ok) {
      const errData = await response.text().catch(() => '');
      console.error('[QR Pay] Error creando preferencia MP:', errData);
      return NextResponse.json(
        { error: 'No se pudo generar el link de pago con Mercado Pago.' },
        { status: response.status }
      );
    }

    const mpData = await response.json();
    await adminAwareUpdateDoc('trips', tripId, {
      externalReference: resolvedExternalRef,
      mpPreferenceId: mpData.id,
      mpCheckoutUrl: mpData.init_point,
      mpSplitApplied: sellerOAuthConnected,
      mpDriverCollectorId: driverCollectorId || null,
      mpCommissionPct: commissionPct,
      mpBaseCommissionFee: effectiveBaseFee,
      mpDebtRecovered: effectiveDebtRecovered,
      mpMarketplaceFee: effectiveMarketplaceFee,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      initPoint: mpData.init_point,
      tripId,
      splitApplied: sellerOAuthConnected,
    });
  } catch (err: any) {
    console.error('[QR Pay POST Error]:', err);
    return NextResponse.json(
      { error: 'Error interno al generar cobro QR.' },
      { status: 500 }
    );
  }
}
