import { NextRequest, NextResponse } from 'next/server';
import { getMpMarketplaceConfig } from '@/lib/mp-oauth';

// POST /api/checkout/wallet-connect
// Genera la URL oficial de autorización OAuth 2.0 de Mercado Pago Marketplace
// para vincular cuentas cobradoras (Conductores TravelCab y Afiliados/Partners para Split de Pagos).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, role = 'driver' } = body || {};

    if (!userId) {
      return NextResponse.json({ error: 'userId es requerido' }, { status: 400 });
    }

    // Los pasajeros pagan sus viajes directamente por Checkout Pro (dinero en cuenta + tarjetas en su app MP)
    // y no requieren OAuth de Marketplace (OAuth en MP es solo para cuentas cobradoras / Split).
    if (role === 'passenger') {
      return NextResponse.json(
        {
          error:
            'Los pasajeros no necesitan vincular OAuth. Al confirmar un viaje con Mercado Pago se abre Checkout Pro directamente con tu dinero en cuenta y tarjetas guardadas.',
          requiresOAuth: false,
          checkoutMode: 'checkout_pro',
        },
        { status: 400 }
      );
    }

    const cfg = getMpMarketplaceConfig(req.nextUrl?.origin);

    if (!cfg.hasOAuthCredentials) {
      return NextResponse.json(
        {
          error:
            'Mercado Pago Marketplace aún no tiene configurados MP_CLIENT_ID y MP_CLIENT_SECRET en el servidor.',
          missingConfig: {
            clientId: !cfg.clientId,
            clientSecret: !cfg.clientSecret,
          },
        },
        { status: 503 }
      );
    }

    const normalizedRole = role === 'affiliate' || role === 'partner' ? 'affiliate' : 'driver';
    const state = `${normalizedRole}_${userId}`;

    const authParams = new URLSearchParams({
      client_id: cfg.clientId,
      response_type: 'code',
      platform_id: 'mp',
      state,
      redirect_uri: cfg.redirectUri,
    });

    const realAuthUrl = `https://auth.mercadopago.com.ar/authorization?${authParams.toString()}`;

    return NextResponse.json({
      url: realAuthUrl,
      isReal: true,
      role: normalizedRole,
      redirectUri: cfg.redirectUri,
      status: 'pending',
    });
  } catch (error: any) {
    console.error('[MP OAuth Init Error]:', error);
    return NextResponse.json(
      { error: 'Error interno al generar enlace de Mercado Pago OAuth', detail: error.message },
      { status: 500 }
    );
  }
}
