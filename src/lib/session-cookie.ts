import crypto from 'crypto';

export const SESSION_COOKIE_NAME = 'ta_session';
export const STAFF_ROLES = new Set(['super_admin', 'admin', 'operator', 'supervisor']);

export interface SessionPayload {
  uid: string;
  email: string;
  role: string;
  exp: number;
}

let warnedFallback = false;

function getSessionSecret(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.MP_WEBHOOK_SECRET ||
    process.env.FIREBASE_BACKEND_PASSWORD ||
    process.env.MP_CLIENT_SECRET ||
    '';

  if (!process.env.SESSION_SECRET && !warnedFallback) {
    warnedFallback = true;
    console.warn(
      '[session-cookie] SESSION_SECRET no configurado; usando clave derivada temporal.'
    );
  }

  return crypto.createHash('sha256').update(raw || 'travelapp-dev-only-secret').digest();
}

export function signSessionCookie(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionCookie(rawValue?: string | null): SessionPayload | null {
  if (!rawValue || typeof rawValue !== 'string') return null;
  const dotIdx = rawValue.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = rawValue.slice(0, dotIdx);
  const sig = rawValue.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.uid || !parsed?.role || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
