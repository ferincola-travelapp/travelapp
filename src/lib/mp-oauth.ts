import {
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

/**
 * Resuelve credenciales de Mercado Pago Marketplace (OAuth + Split).
 * Prioriza variables dedicadas de Marketplace si existen y hace fallback a MP_*.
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
 * Permite separar reportes por aplicación (TravelCab Marketplace vs TravelMarket vs Experience vs Luna Viajera).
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
 * Obtiene un access_token válido del conductor (refrescándolo automáticamente si está por vencer).
 * Compatible con todos los nombres de campos históricos en Firestore.
 */
export async function getValidDriverMpToken(
  driverId: string
): Promise<DriverMpTokenResult> {
  if (!driverId) {
    return { accessToken: null, collectorId: null, email: null, linked: false, refreshed: false };
  }

  let driverData: any = null;
  let sourceCollection: 'drivers' | 'users' = 'drivers';

  try {
    const snap = await adminAwareGetDoc('drivers', driverId);
    if (snap.exists && snap.data()) {
      driverData = snap.data();
      sourceCollection = 'drivers';
    }
  } catch (err) {
    console.warn('[MP OAuth] Error leyendo drivers/' + driverId, err);
  }

  if (!driverData?.mpDriverAccessToken && !driverData?.mpCredentials?.accessToken && !driverData?.mpAccessToken) {
    try {
      const userSnap = await adminAwareGetDoc('users', driverId);
      if (userSnap.exists && userSnap.data()) {
        const uData = userSnap.data();
        if (uData.mpDriverAccessToken || uData.mpCredentials?.accessToken || uData.mpAccessToken) {
          driverData = uData;
          sourceCollection = 'users';
        }
      }
    } catch {
      // Continuar
    }
  }

  if (!driverData) {
    return { accessToken: null, collectorId: null, email: null, linked: false, refreshed: false };
  }

  const currentAccessToken: string | null =
    driverData.mpDriverAccessToken ||
    driverData.mpCredentials?.accessToken ||
    driverData.mpAccessToken ||
    null;

  const currentRefreshToken: string | null =
    driverData.mpDriverRefreshToken ||
    driverData.mpCredentials?.refreshToken ||
    null;

  const collectorId: string | null =
    driverData.mpDriverUserId ||
    driverData.mpCredentials?.userId ||
    null;

  const email: string | null =
    driverData.mpDriverEmail ||
    driverData.mercadoPagoEmail ||
    null;

  const expiresAt: number = Number(
    driverData.mpExpiresAt || driverData.mpCredentials?.expiresAt || 0
  );

  if (!currentAccessToken || driverData.mpLinked === false || driverData.mpStatus === 'unlinked') {
    return { accessToken: null, collectorId, email, linked: false, refreshed: false };
  }

  // Si falta menos de 24 horas para vencer y tenemos refresh_token, renovarlo automáticamente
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
          const updatePayload = {
            mpLinked: true,
            mercadoPagoLinked: true,
            mpDriverAccessToken: refreshedData.access_token,
            mpDriverRefreshToken: refreshedData.refresh_token || currentRefreshToken,
            mpExpiresAt: newExpiresAt,
            mpStatus: 'active',
            mpCredentials: {
              accessToken: refreshedData.access_token,
              refreshToken: refreshedData.refresh_token || currentRefreshToken,
              userId: String(refreshedData.user_id || collectorId || ''),
              publicKey: refreshedData.public_key || driverData.mpPublicKey || '',
              expiresAt: newExpiresAt,
            },
          };

          await adminAwareSetDoc(sourceCollection, driverId, updatePayload, true).catch(() => {});
          if (sourceCollection === 'drivers') {
            await adminAwareUpdateDoc('users', driverId, updatePayload).catch(() => {});
          }

          return {
            accessToken: refreshedData.access_token,
            collectorId: String(refreshedData.user_id || collectorId || ''),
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
    collectorId: collectorId ? String(collectorId) : null,
    email,
    linked: true,
    refreshed: false,
  };
}

/**
 * Busca el access_token de un conductor por su mpDriverUserId (Collector ID de Mercado Pago).
 * Necesario para consultar /v1/payments/{id} cuando llega un webhook de un pago con Split.
 */
export async function findDriverAccessTokenByMpUserId(
  mpUserId: string
): Promise<string | null> {
  if (!mpUserId) return null;
  try {
    const snap = await adminAwareGetDocs('drivers', {
      where: [['mpDriverUserId', '==', String(mpUserId)]],
      limit: 1,
    });
    if (!snap.empty) {
      const d = snap.docs[0].data();
      return d?.mpDriverAccessToken || d?.mpCredentials?.accessToken || d?.mpAccessToken || null;
    }
  } catch (err) {
    console.warn('[MP OAuth] Error buscando driver por mpDriverUserId:', err);
  }
  return null;
}
