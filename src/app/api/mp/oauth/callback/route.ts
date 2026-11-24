import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import { getMpMarketplaceConfig } from '@/lib/mp-oauth';

function renderHtml(title: string, bodyHtml: string, status = 200) {
  return new NextResponse(
    `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — TravelApp Ecosistema</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #0A2A5B; color: #fff; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; box-sizing: border-box; }
    .card { background: #ffffff; color: #1e293b; border-radius: 24px; padding: 32px 24px; max-width: 420px; width: 100%; text-align: center; box-shadow: 0 20px 35px rgba(0,0,0,0.28); }
    .icon-badge { width: 68px; height: 68px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 18px auto; font-size: 32px; font-weight: 800; }
    .ok { background: #ecfdf5; color: #10b981; }
    .err { background: #fef2f2; color: #ef4444; }
    h1 { font-size: 21px; font-weight: 800; margin: 0 0 8px 0; color: #0f172a; }
    p { font-size: 14px; color: #64748b; margin: 0 0 20px 0; line-height: 1.5; }
    .details { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; text-align: left; font-size: 12px; color: #475569; margin-bottom: 22px; }
    .details div { margin-bottom: 6px; word-break: break-all; }
    .details div:last-child { margin-bottom: 0; }
    .btn { display: inline-block; width: 100%; box-sizing: border-box; background: #009EE3; color: #fff; text-decoration: none; font-weight: 800; font-size: 14px; padding: 14px 18px; border-radius: 14px; }
  </style>
</head>
<body>
  <div class="card">${bodyHtml}</div>
</body>
</html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status }
  );
}

// GET /api/mp/oauth/callback
// Procesa el callback OAuth 2.0 de Mercado Pago Marketplace para Conductores y Afiliados.
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state') || ''; // Formato: "driver_UID" o "affiliate_UID"
    const errorParam = url.searchParams.get('error');
    const errorDesc = url.searchParams.get('error_description');

    if (errorParam) {
      console.error('[MP OAuth Callback Error]:', errorParam, errorDesc);
      return renderHtml(
        'Vinculación Cancelada',
        `<div class="icon-badge err">✕</div>
         <h1>Vinculación no completada</h1>
         <p>${errorDesc || errorParam}</p>
         <a class="btn" href="travelapp-driver://mp-linked?status=error">Volver a la aplicación</a>`,
        400
      );
    }

    if (!code) {
      return renderHtml(
        'Código faltante',
        `<div class="icon-badge err">!</div>
         <h1>Falta el código de autorización</h1>
         <p>Mercado Pago no devolvió el parámetro de autorización. Intentá nuevamente desde la app.</p>
         <a class="btn" href="travelapp-driver://mp-linked?status=error">Volver a la aplicación</a>`,
        400
      );
    }

    const cfg = getMpMarketplaceConfig(url.origin);

    if (!cfg.hasOAuthCredentials) {
      console.error('[MP OAuth Callback] Faltan MP_CLIENT_ID o MP_CLIENT_SECRET en el servidor.');
      return renderHtml(
        'Configuración Pendiente',
        `<div class="icon-badge err">!</div>
         <h1>Faltan credenciales OAuth en el servidor</h1>
         <p>El servidor no tiene configuradas las variables MP_CLIENT_ID / MP_CLIENT_SECRET de Mercado Pago Marketplace.</p>`,
        503
      );
    }

    // 1. Intercambiar 'code' por 'access_token' + 'refresh_token' en la API oficial OAuth de Mercado Pago
    const tokenRes = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => '');
      console.error('[MP OAuth Callback] Error al intercambiar código:', tokenRes.status, errText);
      return renderHtml(
        'Error al autorizar',
        `<div class="icon-badge err">✕</div>
         <h1>Mercado Pago rechazó la autorización</h1>
         <p>Verificá que la Redirect URI configurada en Mercado Pago Developers coincida exactamente con el servidor y volvé a intentarlo.</p>
         <div class="details">
           <div><strong>Redirect URI usada:</strong> ${cfg.redirectUri}</div>
           <div><strong>HTTP:</strong> ${tokenRes.status}</div>
         </div>
         <a class="btn" href="travelapp-driver://mp-linked?status=error">Volver a la aplicación</a>`,
        502
      );
    }

    const mpTokenData = await tokenRes.json();
    console.log('[MP OAuth Callback] Token otorgado con éxito. Collector ID:', mpTokenData.user_id);

    // 2. Consultar datos de la cuenta vinculada (/users/me) para mostrar el email real en la app
    let mpAccountEmail = '';
    let mpNickname = '';
    try {
      const meRes = await fetch('https://api.mercadopago.com/users/me', {
        headers: { Authorization: `Bearer ${mpTokenData.access_token}` },
      });
      if (meRes.ok) {
        const me = await meRes.json();
        mpAccountEmail = me.email || '';
        mpNickname = me.nickname || '';
      }
    } catch {
      // No bloqueante
    }

    // 3. Parsear rol y targetUserId desde state
    let role: 'driver' | 'affiliate' | 'passenger' = 'driver';
    let targetUserId = state.trim();

    if (state.startsWith('driver_')) {
      role = 'driver';
      targetUserId = state.slice('driver_'.length);
    } else if (state.startsWith('affiliate_') || state.startsWith('partner_')) {
      role = 'affiliate';
      targetUserId = state.replace(/^(affiliate_|partner_)/, '');
    } else if (state.startsWith('passenger_')) {
      role = 'passenger';
      targetUserId = state.slice('passenger_'.length);
    }

    if (!targetUserId) {
      return renderHtml(
        'Usuario no identificado',
        `<div class="icon-badge err">!</div>
         <h1>No pudimos identificar tu cuenta</h1>
         <p>Regresá a la app e iniciá la vinculación nuevamente desde tu Billetera.</p>`,
        400
      );
    }

    // Compatibilidad si llegó un email en vez de UID (flujo viejo)
    if (role === 'driver' && targetUserId.includes('@')) {
      try {
        const byEmail = await adminAwareGetDocs('drivers', {
          where: [['email', '==', decodeURIComponent(targetUserId).toLowerCase()]],
          limit: 1,
        });
        if (!byEmail.empty) {
          targetUserId = byEmail.docs[0].id;
        }
      } catch {
        // Continuar
      }
    }

    // 4. Guardar credenciales unificadas en Firestore usando Firebase Admin / Server helper
    const timestamp = Date.now();
    const expiresAt = timestamp + Number(mpTokenData.expires_in || 15552000) * 1000;

    try {
      if (role === 'driver') {
        const mpDriverPayload: Record<string, any> = {
          mpLinked: true,
          mercadoPagoLinked: true,
          mpDriverUserId: String(mpTokenData.user_id),
          mpDriverAccessToken: mpTokenData.access_token,
          mpDriverRefreshToken: mpTokenData.refresh_token || '',
          mpPublicKey: mpTokenData.public_key || '',
          mpScope: mpTokenData.scope || '',
          mpExpiresAt: expiresAt,
          mpLinkedAt: timestamp,
          mpStatus: 'active',
          mpCredentials: {
            accessToken: mpTokenData.access_token,
            refreshToken: mpTokenData.refresh_token || '',
            userId: String(mpTokenData.user_id),
            publicKey: mpTokenData.public_key || '',
            expiresAt,
          },
          ...(mpAccountEmail ? { mpDriverEmail: mpAccountEmail, mercadoPagoEmail: mpAccountEmail } : {}),
          ...(mpNickname ? { mpNickname } : {}),
        };

        await adminAwareSetDoc('drivers', targetUserId, mpDriverPayload, true);

        const userSnap = await adminAwareGetDoc('users', targetUserId).catch(() => null);
        if (userSnap?.exists) {
          await adminAwareUpdateDoc('users', targetUserId, mpDriverPayload).catch(() => {});
        }
      } else if (role === 'affiliate') {
        const mpPartnerPayload: Record<string, any> = {
          mpLinked: true,
          mpUserId: String(mpTokenData.user_id),
          mpLinkedAt: timestamp,
          mpStatus: 'active',
          ...(mpAccountEmail ? { mpEmail: mpAccountEmail } : {}),
          mpCredentials: {
            accessToken: mpTokenData.access_token,
            refreshToken: mpTokenData.refresh_token || '',
            userId: String(mpTokenData.user_id),
            publicKey: mpTokenData.public_key || '',
            expiresAt,
          },
        };

        await adminAwareSetDoc('partners', targetUserId, mpPartnerPayload, true).catch(() => {});
        await adminAwareSetDoc('affiliates', targetUserId, mpPartnerPayload, true).catch(() => {});
      } else {
        await adminAwareSetDoc(
          'users',
          targetUserId,
          {
            mpLinked: true,
            mpUserId: String(mpTokenData.user_id),
            ...(mpAccountEmail ? { mpUserEmail: mpAccountEmail } : {}),
            mpLinkedAt: timestamp,
            mpStatus: 'active',
          },
          true
        );
      }
    } catch (dbErr: any) {
      console.error('[MP OAuth Callback DB Error]:', dbErr);
      return renderHtml(
        'Error al guardar vinculación',
        `<div class="icon-badge err">!</div>
         <h1>Mercado Pago autorizó, pero no se pudo guardar en tu cuenta</h1>
         <p>Verificá que FIREBASE_BACKEND_EMAIL / FIREBASE_BACKEND_PASSWORD (o FIREBASE_SERVICE_ACCOUNT_JSON) estén configurados en Vercel para permitir escribir tokens OAuth en Firestore.</p>
         <div class="details"><div><strong>Detalle técnico:</strong> ${String(dbErr?.message || 'Permission denied')}</div></div>
         <a class="btn" href="travelapp-driver://mp-linked?status=db_error">Volver a la aplicación</a>`,
        500
      );
    }

    const appDeepLink =
      role === 'driver'
        ? `travelapp-driver://mp-linked?status=success&collector_id=${encodeURIComponent(String(mpTokenData.user_id))}`
        : `travelapp-client://mp-linked?status=success`;

    return renderHtml(
      'Mercado Pago Conectado',
      `<div class="icon-badge ok">✓</div>
       <h1>¡Cuenta Conectada con Éxito!</h1>
       <p>Tu cuenta de Mercado Pago quedó vinculada a <strong>TravelApp Ecosistema</strong> para recibir cobros digitales con Split automático.</p>
       <div class="details">
         <div><strong>Rol:</strong> ${role === 'driver' ? 'Socio Conductor (Split TravelCab)' : role === 'affiliate' ? 'Afiliado / Partner (Split)' : 'Usuario'}</div>
         ${mpAccountEmail ? `<div><strong>Cuenta MP:</strong> ${mpAccountEmail}</div>` : ''}
         <div><strong>Collector ID MP:</strong> ${mpTokenData.user_id}</div>
         <div><strong>Estado:</strong> Vinculación Activa 🟢</div>
       </div>
       <a class="btn" href="${appDeepLink}">Volver a TravelApp Conductor</a>
       <p style="font-size:12px;color:#94a3b8;margin:14px 0 0 0;">También podés cerrar esta pestaña y regresar a la app: el estado se actualiza al instante.</p>
       <script>setTimeout(function(){ window.location.href = ${JSON.stringify(appDeepLink)}; }, 1200);</script>`,
      200
    );
  } catch (error: any) {
    console.error('[MP OAuth Callback Exception]:', error);
    return NextResponse.json(
      { error: 'Internal Server Error', detail: error.message },
      { status: 500 }
    );
  }
}
