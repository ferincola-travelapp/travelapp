// =============================================================================
// META SOCIAL WEBHOOK — Instagram DM, Facebook Messenger & Post Comments
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireAdmin } from '@/lib/api-auth';
import { getMetaSocialConfig, fetchRecentSocialPosts } from '@/lib/meta-social';
import { handleMetaSocialWebhookPayload } from '@/lib/meta-social-webhook';

export const maxDuration = 60;

function verifyMetaHubSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  if (!appSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[Meta Social Webhook] META_APP_SECRET no configurado en producción.');
      return false;
    }
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const receivedHex = signatureHeader.slice(7).trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(receivedHex)) return false;
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(receivedHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get('action') === 'list_posts') {
    const authRes = await requireAdmin(req);
    if (authRes.error) return authRes.error;
    const posts = await fetchRecentSocialPosts();
    return NextResponse.json({ success: true, posts });
  }

  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const { verifyToken } = getMetaSocialConfig();

  if (verifyToken && mode === 'subscribe' && token === verifyToken) {
    console.log('[Meta Social Webhook] Verificado con éxito por Meta.');
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get('x-hub-signature-256');
    if (!verifyMetaHubSignature(rawBody, sig)) {
      return NextResponse.json({ error: 'Invalid Meta signature' }, { status: 401 });
    }
    const body = JSON.parse(rawBody || '{}');
    return await handleMetaSocialWebhookPayload(body);
  } catch (error: any) {
    console.error('[Meta Social Webhook] Error procesando evento:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
