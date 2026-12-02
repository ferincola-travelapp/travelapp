import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import {
  getMpMarketplaceConfig,
  signOAuthState,
  unlinkDriverMpAccount,
} from '@/lib/mp-oauth';

// POST /api/checkout/wallet-connect
// Genera la URL oficial autenticada y firmada (HMAC state) de OAuth 2.0 Mercado Pago Marketplace.
export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const { userId, role = 'driver' } = body || {};

    if (role === 'passenger') {
      return NextResponse.json(
        {
          error:
            'Los pasajeros no necesitan vincular OAuth. Al confirmar un viaje con Mercado Pago se abre Checkout Pro directamente.',
          requiresOAuth: false,
          checkoutMode: 'checkout_pro',
        },
        { status: 400 }
      );
    }

    const targetUid =
      authRes.user.isAdmin && userId ? String(userId) : authRes.user.uid;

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

    const normalizedRole =
      role === 'affiliate' || role === 'partner' ? 'affiliate' : 'driver';
    const state = signOAuthState(normalizedRole, targetUid);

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

// DELETE /api/checkout/wallet-connect
// Desvincula completamente los tokens OAuth privados y las referencias en drivers/users.
export async function DELETE(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const targetUid =
      authRes.user.isAdmin && body?.userId ? String(body.userId) : authRes.user.uid;

    await unlinkDriverMpAccount(targetUid);
    return NextResponse.json({ success: true, unlinked: true });
  } catch (error: any) {
    console.error('[MP OAuth Unlink Error]:', error);
    return NextResponse.json(
      { error: 'No se pudo desvincular la cuenta de Mercado Pago.' },
      { status: 500 }
    );
  }
}
