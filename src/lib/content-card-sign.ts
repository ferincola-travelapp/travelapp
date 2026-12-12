import crypto from 'crypto';

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.CRON_SECRET ||
    process.env.GEMINI_API_KEY ||
    'travelapp-content-studio-card-key-2026'
  );
}

export function signCardParams(
  draftId: string,
  format: 'feed' | 'story',
  brand: 'TravelApp' | 'TravelCab'
): string {
  const payload = `${draftId}:${format}:${brand}`;
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex')
    .slice(0, 32);
}

export function verifyCardSignature(
  draftId: string,
  format: 'feed' | 'story',
  brand: 'TravelApp' | 'TravelCab',
  sig: string
): boolean {
  if (!sig) return false;
  const expected = signCardParams(draftId, format, brand);
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(sig, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}
