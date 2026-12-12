import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  evaluateEmailRelevance,
  extractPdfTextWithGemini,
  generateContentDraft,
  scanImapInbox,
  stripHtmlToText,
} from '@/lib/content-studio-engine';
import {
  getContentStudioConfig,
  listContentDrafts,
  saveSourceEmail,
} from '@/lib/content-studio-store';
import { getUpcomingEphemerides } from '@/lib/ephemerides-calendar';
import { ContentBrand } from '@/types/content-studio';

export const runtime = 'nodejs';
export const maxDuration = 60;

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function authorizeIngest(
  req: NextRequest
): Promise<{ ok: true; bearerToken?: string; isCron?: boolean } | { ok: false; response: NextResponse }> {
  const cronSecret = process.env.CRON_SECRET;
  const headerSecret = req.headers.get('x-cron-secret') || '';
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (
    cronSecret &&
    ((headerSecret && safeSecretEqual(headerSecret, cronSecret)) ||
      (bearerToken && safeSecretEqual(bearerToken, cronSecret)))
  ) {
    return { ok: true, isCron: true };
  }

  const authRes = await requireAdmin(req);
  if (authRes.error) {
    return { ok: false, response: authRes.error };
  }
  return { ok: true, bearerToken: authRes.idToken || undefined };
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.toLowerCase().trim();
  if (clean === '::1' || clean === '::') return true;
  if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) return true;
  if (clean.startsWith('::ffff:')) return isPrivateOrBlockedIp(clean.slice(7));
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  }
  return false;
}

async function fetchPublicSafeUrlText(rawUrl: string): Promise<{ title: string; text: string }> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protocolo no permitido.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Destino de red interna bloqueado.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) throw new Error('IP privada bloqueada.');
  } else {
    const records = await dns.lookup(hostname, { all: true });
    if (!records?.length) throw new Error('No se pudo resolver el host.');
    for (const r of records) {
      if (isPrivateOrBlockedIp(r.address)) {
        throw new Error('El host resuelve a una IP privada.');
      }
    }
  }

  const res = await fetch(parsed.toString(), {
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; TravelAppContentStudio/1.0)',
      Accept: 'text/html,application/xhtml+xml,text/plain',
    },
  });
  if (!res.ok) {
    throw new Error(`No se pudo descargar la URL (HTTP ${res.status})`);
  }
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : parsed.hostname;
  const text = stripHtmlToText(html).slice(0, 20000);
  return { title, text };
}

async function runImapAndEphemerisCheck(authToken?: string, maxMessages = 15) {
  const imapResult = await scanImapInbox(maxMessages, authToken);

  const config = await getContentStudioConfig(authToken);
  let ephemerisDraftsCreated = 0;

  if (config.autoGenerateEphemerides) {
    const upcoming = getUpcomingEphemerides(config.customEphemerides);
    const dueSoon = upcoming.filter((e) => e.daysUntil <= config.ephemerisLeadDays);
    if (dueSoon.length > 0) {
      const existingDrafts = await listContentDrafts(authToken);
      for (const eph of dueSoon.slice(0, 2)) {
        const alreadyHasDraft = existingDrafts.some((d) => d.ephemerisId === eph.id);
        if (!alreadyHasDraft) {
          await generateContentDraft(
            {
              type: 'ephemeris',
              ephemeris: eph,
              mode: eph.suggestedMode,
              brand: eph.defaultBrand,
            },
            authToken
          );
          ephemerisDraftsCreated++;
        }
      }
    }
  }

  return { ...imapResult, ephemerisDraftsCreated };
}

export async function GET(req: NextRequest) {
  const auth = await authorizeIngest(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(30, Math.max(1, Number(searchParams.get('limit') || 15)));
    const result = await runImapAndEphemerisCheck(auth.bearerToken, limit);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('[ContentStudio Ingest GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error escaneando casilla IMAP.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeIngest(req);
  if (!auth.ok) return auth.response;

  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const customBrand = (formData.get('brand') as ContentBrand) || 'TravelApp';
      const autoDraft = formData.get('autoGenerateDraft') !== 'false';

      if (!file) {
        return NextResponse.json({ error: 'Adjuntá un archivo PDF o texto.' }, { status: 400 });
      }
      const fileName = file.name || 'promo';
      const title = fileName.replace(/\.[^/.]+$/, '');
      let rawText = '';

      if (fileName.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        const buf = Buffer.from(await file.arrayBuffer());
        if (buf.byteLength > 10 * 1024 * 1024) {
          return NextResponse.json({ error: 'El PDF supera 10 MB.' }, { status: 400 });
        }
        rawText = await extractPdfTextWithGemini(buf.toString('base64'), fileName);
      } else {
        rawText = (await file.text()).trim().slice(0, 20000);
      }

      if (!rawText) {
        return NextResponse.json({ error: 'No se pudo extraer texto del archivo.' }, { status: 400 });
      }

      const evaluation = await evaluateEmailRelevance({
        subject: title,
        from: 'Carga Manual (Archivo)',
        rawText,
        extractedLinks: [],
      });

      const savedEmail = await saveSourceEmail(
        {
          messageId: `manual-pdf-${Date.now()}`,
          subject: title,
          from: 'Carga Manual (Archivo)',
          receivedAt: Date.now(),
          rawText,
          sourceType: 'manual_pdf',
          extractedLinks: [],
          relevanceScore: evaluation.relevanceScore,
          relevanceReason: evaluation.relevanceReason,
          suggestedBrand: customBrand || evaluation.suggestedBrand,
          category: evaluation.category,
          keyFacts: evaluation.keyFacts,
          status: 'new',
          createdAt: Date.now(),
        },
        auth.bearerToken
      );

      let draft = null;
      if (autoDraft) {
        draft = await generateContentDraft({ type: 'email', email: savedEmail }, auth.bearerToken);
      }

      return NextResponse.json({ success: true, email: savedEmail, draft });
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'scan_imap';

    if (action === 'scan_imap') {
      const limit = Math.min(30, Math.max(1, Number(body.limit || 15)));
      const result = await runImapAndEphemerisCheck(auth.bearerToken, limit);
      return NextResponse.json({ success: true, ...result });
    }

    if (action === 'manual') {
      const rawUrl = String(body.url || '').trim();
      let subject = String(body.title || '').trim();
      let rawText = String(body.content || '').trim();
      const customBrand = (body.brand as ContentBrand) || 'TravelApp';
      const autoDraft = body.autoGenerateDraft !== false;
      const extractedLinks: string[] = [];

      if (rawUrl) {
        const fetched = await fetchPublicSafeUrlText(rawUrl);
        if (!subject) subject = fetched.title;
        rawText = rawText ? `${rawText}\n\n${fetched.text}` : fetched.text;
        extractedLinks.push(rawUrl);
      }

      if (!rawText && !subject) {
        return NextResponse.json(
          { error: 'Ingresá un texto, promoción o URL válida.' },
          { status: 400 }
        );
      }

      const finalSubject = subject || rawText.slice(0, 60);
      const evaluation = await evaluateEmailRelevance({
        subject: finalSubject,
        from: rawUrl ? `Link (${new URL(rawUrl).hostname})` : 'Carga Manual (Texto)',
        rawText: rawText || finalSubject,
        extractedLinks,
      });

      const savedEmail = await saveSourceEmail(
        {
          messageId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          subject: finalSubject,
          from: rawUrl ? `URL: ${rawUrl}` : 'Carga Manual (Equipo)',
          receivedAt: Date.now(),
          rawText: (rawText || finalSubject).slice(0, 20000),
          sourceType: rawUrl ? 'manual_url' : 'manual_text',
          extractedLinks,
          relevanceScore: evaluation.relevanceScore,
          relevanceReason: evaluation.relevanceReason,
          suggestedBrand: customBrand || evaluation.suggestedBrand,
          category: evaluation.category,
          keyFacts: evaluation.keyFacts,
          status: 'new',
          createdAt: Date.now(),
        },
        auth.bearerToken
      );

      let draft = null;
      if (autoDraft) {
        draft = await generateContentDraft({ type: 'email', email: savedEmail }, auth.bearerToken);
      }

      return NextResponse.json({ success: true, email: savedEmail, draft });
    }

    return NextResponse.json({ error: 'Acción no soportada.' }, { status: 400 });
  } catch (err: any) {
    console.error('[ContentStudio Ingest POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error en ingesta de contenidos.' },
      { status: 500 }
    );
  }
}
