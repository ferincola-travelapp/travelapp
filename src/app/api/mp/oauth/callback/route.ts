import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareGetDoc,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import { getMpMarketplaceConfig, verifyOAuthState } from '@/lib/mp-oauth';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtml(title: string, bodyHtml: string, status = 200) {
  const safeTitle = escapeHtml(title);
  return new NextResponse(
    `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle} — TravelApp Ecosistema</title>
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
// Procesa el callback OAuth 2.0 firmado con HMAC state y guarda tokens en colección privada.
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const rawState = url.searchParams.get('state') || '';
    const errorParam = url.searchParams.get('error');
    const errorDesc = url.searchParams.get('error_description');

    if (errorParam) {
      console.error('[MP OAuth Callback Error]:', errorParam, errorDesc);
      return renderHtml(
        'Vinculación Cancelada',
        `<div class="icon-badge err">✕</div>
         <h1>Vinculación no completada</h1>
         <p>${escapeHtml(errorDesc || errorParam)}</p>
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

    const verifiedState = verifyOAuthState(rawState);
    if (!verifiedState) {
      return renderHtml(
        'Sesión OAuth expirada o inválida',
        `<div class="icon-badge err">!</div>
         <h1>Enlace de autorización inválido o vencido</h1>
         <p>Por seguridad, iniciá nuevamente la vinculación desde tu Billetera en la app.</p>
         <a class="btn" href="travelapp-driver://mp-linked?status=invalid_state">Volver a la aplicación</a>`,
        400
      );
    }

    const { role, uid: targetUserId } = verifiedState;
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
           <div><strong>Redirect URI usada:</strong> ${escapeHtml(cfg.redirectUri)}</div>
           <div><strong>HTTP:</strong> ${escapeHtml(tokenRes.status)}</div>
         </div>
         <a class="btn" href="travelapp-driver://mp-linked?status=error">Volver a la aplicación</a>`,
        502
      );
    }

    const mpTokenData = await tokenRes.json();
    console.log('[MP OAuth Callback] Token otorgado con éxito. Collector ID:', mpTokenData.user_id);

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

    const timestamp = Date.now();
    const expiresAt = timestamp + Number(mpTokenData.expires_in || 15552000) * 1000;
    const collectorIdStr = String(mpTokenData.user_id || '');

    try {
      // 1. Guardar los secretos EXCLUSIVAMENTE en colección privada del servidor
      await adminAwareSetDoc(
        'mp_oauth_tokens',
        targetUserId,
        {
          uid: targetUserId,
          role,
          mpCollectorId: collectorIdStr,
          accessToken: mpTokenData.access_token,
          refreshToken: mpTokenData.refresh_token || '',
          publicKey: mpTokenData.public_key || '',
          scope: mpTokenData.scope || '',
          email: mpAccountEmail || '',
          nickname: mpNickname || '',
          expiresAt,
          linkedAt: timestamp,
          updatedAt: timestamp,
          status: 'active',
        },
        true
      );

      // 2. Guardar solo metadata pública no sensible en drivers / users / partners / affiliates
      if (role === 'driver') {
        const publicDriverMeta: Record<string, any> = {
          mpLinked: true,
          mercadoPagoLinked: true,
          mpDriverUserId: collectorIdStr,
          mpPublicKey: mpTokenData.public_key || '',
          mpScope: mpTokenData.scope || '',
          mpExpiresAt: expiresAt,
          mpLinkedAt: timestamp,
          mpStatus: 'active',
          mpDriverAccessToken: null,
          mpDriverRefreshToken: null,
          mpCredentials: null,
          ...(mpAccountEmail ? { mpDriverEmail: mpAccountEmail, mercadoPagoEmail: mpAccountEmail } : {}),
          ...(mpNickname ? { mpNickname } : {}),
        };

        await adminAwareSetDoc('drivers', targetUserId, publicDriverMeta, true);

        const userSnap = await adminAwareGetDoc('users', targetUserId).catch(() => null);
        if (userSnap?.exists) {
          await adminAwareUpdateDoc('users', targetUserId, publicDriverMeta).catch(() => {});
        }
      } else if (role === 'affiliate') {
        const publicPartnerMeta: Record<string, any> = {
          mpLinked: true,
          mpUserId: collectorIdStr,
          mpLinkedAt: timestamp,
          mpStatus: 'active',
          mpCredentials: null,
          ...(mpAccountEmail ? { mpEmail: mpAccountEmail } : {}),
        };
        await adminAwareSetDoc('partners', targetUserId, publicPartnerMeta, true).catch(() => {});
        await adminAwareSetDoc('affiliates', targetUserId, publicPartnerMeta, true).catch(() => {});
      } else {
        await adminAwareSetDoc(
          'users',
          targetUserId,
          {
            mpLinked: true,
            mpUserId: collectorIdStr,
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
         <p>Verificá las credenciales administrativas de Firebase en el servidor para completar la vinculación.</p>
         <div class="details"><div><strong>Detalle técnico:</strong> ${escapeHtml(dbErr?.message || 'Permission denied')}</div></div>
         <a class="btn" href="travelapp-driver://mp-linked?status=db_error">Volver a la aplicación</a>`,
        500
      );
    }

    const appDeepLink =
      role === 'driver'
        ? `travelapp-driver://mp-linked?status=success&collector_id=${encodeURIComponent(collectorIdStr)}`
        : role === 'affiliate'
        ? `https://travelapp.ar/afiliados/portal?mp=linked`
        : `travelapp-client://mp-linked?status=success`;

    const backButtonLabel =
      role === 'driver'
        ? 'Volver a TravelApp Conductor'
        : role === 'affiliate'
        ? 'Volver al Portal de Embajadores'
        : 'Volver a TravelApp';

    return renderHtml(
      'Mercado Pago Conectado',
      `<div class="icon-badge ok">✓</div>
       <h1>¡Cuenta Conectada con Éxito!</h1>
       <p>Tu cuenta de Mercado Pago quedó vinculada a <strong>TravelApp Ecosistema</strong> para recibir cobros digitales con Split automático.</p>
       <div class="details">
         <div><strong>Rol:</strong> ${role === 'driver' ? 'Socio Conductor (Split TravelCab)' : role === 'affiliate' ? 'Afiliado / Partner (Split)' : 'Usuario'}</div>
         ${mpAccountEmail ? `<div><strong>Cuenta MP:</strong> ${escapeHtml(mpAccountEmail)}</div>` : ''}
         <div><strong>Collector ID MP:</strong> ${escapeHtml(collectorIdStr)}</div>
         <div><strong>Estado:</strong> Vinculación Activa 🟢</div>
       </div>
       <a class="btn" href="${escapeHtml(appDeepLink)}">${escapeHtml(backButtonLabel)}</a>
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
