import crypto from 'crypto';
import {
  adminAwareDeleteDoc,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

export interface MpOAuthConfig {
  clientId: string;
  clientSecret: string;
  platformAccessToken: string;
  redirectUri: string;
  hasOAuthCredentials: boolean;
}

function getSigningSecret(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.MP_MARKETPLACE_CLIENT_SECRET ||
    process.env.MP_CLIENT_SECRET ||
    process.env.MP_WEBHOOK_SECRET ||
    process.env.FIREBASE_BACKEND_PASSWORD ||
    'travelapp-dev-only-mp-secret';
  return crypto.createHash('sha256').update(raw).digest();
}

export function signOAuthState(
  role: 'driver' | 'affiliate' | 'passenger',
  uid: string
): string {
  const payload = {
    r: role,
    u: uid,
    n: crypto.randomBytes(8).toString('hex'),
    exp: Date.now() + 15 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`mp_oauth:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(
  state: string
): { role: 'driver' | 'affiliate' | 'passenger'; uid: string } | null {
  if (!state || typeof state !== 'string') return null;
  const dotIdx = state.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = state.slice(0, dotIdx);
  const sig = state.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`mp_oauth:${encoded}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      r?: string;
      u?: string;
      exp?: number;
    };
    if (!parsed?.u || !parsed?.r || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Date.now()) return null;
    const role =
      parsed.r === 'affiliate'
        ? 'affiliate'
        : parsed.r === 'passenger'
        ? 'passenger'
        : 'driver';
    return { role, uid: parsed.u };
  } catch {
    return null;
  }
}

export function signTripCheckoutSig(tripId: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`trip_verify:${tripId}`)
    .digest('base64url');
}

export function verifyTripCheckoutSig(tripId: string, sig: string | null): boolean {
  if (!tripId || !sig) return false;
  const expected = signTripCheckoutSig(tripId);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Resuelve credenciales de Mercado Pago Marketplace (OAuth + Split).
 */
export function getMpMarketplaceConfig(requestOrigin?: string): MpOAuthConfig {
  const platformAccessToken = (
    process.env.MP_MARKETPLACE_ACCESS_TOKEN ||
    process.env.MP_ACCESS_TOKEN ||
    ''
  ).trim();

  const extractedClientId = platformAccessToken.startsWith('APP_USR-')
    ? platformAccessToken.split('-')[1] || ''
    : '';

  const clientId = (
    process.env.MP_MARKETPLACE_CLIENT_ID ||
    process.env.MP_CLIENT_ID ||
    extractedClientId
  ).trim();

  const clientSecret = (
    process.env.MP_MARKETPLACE_CLIENT_SECRET ||
    process.env.MP_CLIENT_SECRET ||
    ''
  ).trim();

  const cleanBase = (
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    'https://travelapp.ar'
  )
    .trim()
    .replace(/\/+$/, '');

  const redirectUri = (
    process.env.MP_OAUTH_REDIRECT_URI || `${cleanBase}/api/mp/oauth/callback`
  )
    .trim()
    .replace(/([^:]\/)\/+/g, '$1');

  const hasOAuthCredentials = Boolean(
    clientId &&
      clientSecret &&
      !clientId.includes('TU_CLIENT_ID') &&
      !clientSecret.includes('TU_CLIENT_SECRET')
  );

  return {
    clientId,
    clientSecret,
    platformAccessToken,
    redirectUri,
    hasOAuthCredentials,
  };
}

/**
 * Resuelve el Access Token de Mercado Pago según la unidad de negocio.
 */
export function getMpTokenForBusinessUnit(businessUnit?: string): string {
  const unit = (businessUnit || '').toLowerCase().trim();

  if (unit === 'travelcab' || unit === 'cab') {
    return (
      process.env.MP_MARKETPLACE_ACCESS_TOKEN ||
      process.env.MP_ACCESS_TOKEN ||
      ''
    ).trim();
  }
  if (unit === 'lunaviajera' || unit === 'luna') {
    return (
      process.env.MP_LUNAVIAJERA_ACCESS_TOKEN ||
      process.env.MP_EXPERIENCE_ACCESS_TOKEN ||
      process.env.MP_ACCESS_TOKEN ||
      ''
    ).trim();
  }
  if (unit === 'experience' || unit === 'excursion') {
    return (
      process.env.MP_EXPERIENCE_ACCESS_TOKEN ||
      process.env.MP_ACCESS_TOKEN ||
      ''
    ).trim();
  }
  if (unit === 'travelmarket' || unit === 'travelapp' || unit === 'turismo') {
    return (
      process.env.MP_TRAVELMARKET_ACCESS_TOKEN ||
      process.env.MP_ACCESS_TOKEN ||
      ''
    ).trim();
  }

  return (
    process.env.MP_ACCESS_TOKEN ||
    process.env.MP_MARKETPLACE_ACCESS_TOKEN ||
    ''
  ).trim();
}

export interface DriverMpTokenResult {
  accessToken: string | null;
  collectorId: string | null;
  email: string | null;
  linked: boolean;
  refreshed: boolean;
}

/**
 * Obtiene un access_token válido del conductor/partner desde la colección privada `mp_oauth_tokens`.
 * Renueva automáticamente si está por vencer, manteniendo los secretos fuera de colecciones legibles por clientes.
 */
export async function getValidDriverMpToken(
  driverId: string
): Promise<DriverMpTokenResult> {
  if (!driverId) {
    return { accessToken: null, collectorId: null, email: null, linked: false, refreshed: false };
  }

  let tokenData: any = null;
  let driverMeta: any = null;

  try {
    const privateSnap = await adminAwareGetDoc('mp_oauth_tokens', driverId);
    if (privateSnap.exists && privateSnap.data()) {
      tokenData = privateSnap.data();
    }
  } catch (err) {
    console.warn('[MP OAuth] Error leyendo mp_oauth_tokens/' + driverId, err);
  }

  try {
    const driverSnap = await adminAwareGetDoc('drivers', driverId);
    if (driverSnap.exists && driverSnap.data()) {
      driverMeta = driverSnap.data();
    }
  } catch {
    // non-fatal
  }

  if (driverMeta && (driverMeta.mpLinked === false || driverMeta.mpStatus === 'unlinked')) {
    return {
      accessToken: null,
      collectorId: driverMeta.mpDriverUserId || null,
      email: driverMeta.mpDriverEmail || null,
      linked: false,
      refreshed: false,
    };
  }

  if (!tokenData && driverMeta) {
    const legacyAccess =
      driverMeta.mpDriverAccessToken ||
      driverMeta.mpCredentials?.accessToken ||
      driverMeta.mpAccessToken ||
      null;
    if (legacyAccess) {
      tokenData = {
        accessToken: legacyAccess,
        refreshToken:
          driverMeta.mpDriverRefreshToken || driverMeta.mpCredentials?.refreshToken || '',
        mpCollectorId:
          driverMeta.mpDriverUserId || driverMeta.mpCredentials?.userId || '',
        email: driverMeta.mpDriverEmail || driverMeta.mercadoPagoEmail || '',
        expiresAt: driverMeta.mpExpiresAt || driverMeta.mpCredentials?.expiresAt || 0,
      };
    }
  }

  if (!tokenData) {
    return { accessToken: null, collectorId: null, email: null, linked: false, refreshed: false };
  }

  const currentAccessToken: string | null = tokenData.accessToken || null;
  const currentRefreshToken: string | null = tokenData.refreshToken || null;
  const collectorId: string | null = tokenData.mpCollectorId ? String(tokenData.mpCollectorId) : null;
  const email: string | null = tokenData.email || driverMeta?.mpDriverEmail || null;
  const expiresAt = Number(tokenData.expiresAt || 0);

  if (!currentAccessToken || tokenData.status === 'unlinked') {
    return { accessToken: null, collectorId, email, linked: false, refreshed: false };
  }

  const oneDayMs = 24 * 60 * 60 * 1000;
  const shouldRefresh = Boolean(
    currentRefreshToken && expiresAt > 0 && Date.now() > expiresAt - oneDayMs
  );

  if (shouldRefresh) {
    const cfg = getMpMarketplaceConfig();
    if (cfg.hasOAuthCredentials) {
      try {
        const refreshRes = await fetch('https://api.mercadopago.com/oauth/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: new URLSearchParams({
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            grant_type: 'refresh_token',
            refresh_token: currentRefreshToken!,
          }),
        });

        if (refreshRes.ok) {
          const refreshedData = await refreshRes.json();
          const now = Date.now();
          const newExpiresAt = now + Number(refreshedData.expires_in || 15552000) * 1000;
          const newCollector = String(refreshedData.user_id || collectorId || '');

          await adminAwareSetDoc(
            'mp_oauth_tokens',
            driverId,
            {
              uid: driverId,
              mpCollectorId: newCollector,
              accessToken: refreshedData.access_token,
              refreshToken: refreshedData.refresh_token || currentRefreshToken,
              publicKey: refreshedData.public_key || tokenData.publicKey || '',
              expiresAt: newExpiresAt,
              status: 'active',
              updatedAt: now,
            },
            true
          ).catch(() => {});

          const publicMeta = {
            mpLinked: true,
            mercadoPagoLinked: true,
            mpDriverUserId: newCollector,
            mpExpiresAt: newExpiresAt,
            mpStatus: 'active',
          };
          await adminAwareSetDoc('drivers', driverId, publicMeta, true).catch(() => {});

          return {
            accessToken: refreshedData.access_token,
            collectorId: newCollector,
            email,
            linked: true,
            refreshed: true,
          };
        }
      } catch (refreshErr) {
        console.warn('[MP OAuth] No se pudo refrescar token del conductor:', refreshErr);
      }
    }
  }

  return {
    accessToken: currentAccessToken,
    collectorId,
    email,
    linked: true,
    refreshed: false,
  };
}

/**
 * Busca el access_token de un conductor por su mpCollectorId (Collector ID de Mercado Pago).
 */
export async function findDriverAccessTokenByMpUserId(
  mpUserId: string
): Promise<string | null> {
  if (!mpUserId) return null;
  try {
    const privateSnap = await adminAwareGetDocs('mp_oauth_tokens', {
      where: [['mpCollectorId', '==', String(mpUserId)]],
      limit: 1,
    });
    if (!privateSnap.empty) {
      const t = privateSnap.docs[0].data();
      if (t?.status !== 'unlinked' && t?.accessToken) {
        return t.accessToken;
      }
    }
  } catch (err) {
    console.warn('[MP OAuth] Error buscando en mp_oauth_tokens:', err);
  }

  try {
    const snap = await adminAwareGetDocs('drivers', {
      where: [['mpDriverUserId', '==', String(mpUserId)]],
      limit: 1,
    });
    if (!snap.empty) {
      const d = snap.docs[0].data();
      if (d?.mpLinked !== false && d?.mpStatus !== 'unlinked') {
        return d?.mpDriverAccessToken || d?.mpCredentials?.accessToken || d?.mpAccessToken || null;
      }
    }
  } catch (err) {
    console.warn('[MP OAuth] Error buscando driver por mpDriverUserId:', err);
  }
  return null;
}

/**
 * Desvincula completamente la cuenta de Mercado Pago de un conductor/partner en todas las colecciones.
 */
export async function unlinkDriverMpAccount(driverId: string): Promise<void> {
  if (!driverId) return;
  await adminAwareDeleteDoc('mp_oauth_tokens', driverId).catch(() => {});

  const clearPayload: Record<string, any> = {
    mpLinked: false,
    mercadoPagoLinked: false,
    mpDriverUserId: null,
    mpDriverAccessToken: null,
    mpDriverRefreshToken: null,
    mpCredentials: null,
    mpStatus: 'unlinked',
    updatedAt: Date.now(),
  };

  await adminAwareSetDoc('drivers', driverId, clearPayload, true).catch(() => {});
  const userSnap = await adminAwareGetDoc('users', driverId).catch(() => null);
  if (userSnap?.exists) {
    await adminAwareUpdateDoc('users', driverId, clearPayload).catch(() => {});
  }
}
