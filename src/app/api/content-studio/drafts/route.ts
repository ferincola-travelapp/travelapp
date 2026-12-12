import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { generateContentDraft } from '@/lib/content-studio-engine';
import {
  deleteContentDraft,
  deleteSourceEmail,
  getContentStudioConfig,
  listContentDrafts,
  listSourceEmails,
  saveContentStudioConfig,
  updateContentDraft,
  updateSourceEmail,
} from '@/lib/content-studio-store';
import { getAllEphemerides, getUpcomingEphemerides } from '@/lib/ephemerides-calendar';
import { CardTemplateStyle, ContentBrand } from '@/types/content-studio';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  const token = authRes.idToken || undefined;
  try {
    const [emails, drafts, config] = await Promise.all([
      listSourceEmails(token),
      listContentDrafts(token),
      getContentStudioConfig(token),
    ]);

    const upcomingEphemerides = getUpcomingEphemerides(config.customEphemerides);
    const imapConfigured = Boolean(
      process.env.CONTENT_IMAP_USER?.trim() && process.env.CONTENT_IMAP_PASS?.trim()
    );

    return NextResponse.json({
      emails,
      drafts,
      config,
      upcomingEphemerides,
      imapConfigured,
      imapUser: process.env.CONTENT_IMAP_USER || '',
    });
  } catch (err: any) {
    console.error('[ContentStudio Drafts GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error cargando datos del Estudio de Contenidos.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  const token = authRes.idToken || undefined;
  try {
    const body = await req.json();
    const action = body.action as string;

    if (action === 'generate_from_email') {
      const emailId = String(body.emailId || '');
      const emails = await listSourceEmails(token);
      const email = emails.find((e) => e.id === emailId);
      if (!email) {
        return NextResponse.json({ error: 'Correo no encontrado.' }, { status: 404 });
      }
      const draft = await generateContentDraft(
        {
          type: 'email',
          email,
          templateStyle: body.templateStyle as CardTemplateStyle | undefined,
        },
        token
      );
      return NextResponse.json({ success: true, draft });
    }

    if (action === 'generate_from_ephemeris') {
      const ephemerisId = String(body.ephemerisId || '');
      const mode = body.mode === 'escapada_xl' ? 'escapada_xl' : 'institutional';
      const brand = body.brand as ContentBrand | undefined;
      const config = await getContentStudioConfig(token);
      const all = getAllEphemerides(config.customEphemerides);
      const eph = all.find((e) => e.id === ephemerisId);
      if (!eph) {
        return NextResponse.json({ error: 'Efeméride no encontrada.' }, { status: 404 });
      }
      const draft = await generateContentDraft(
        {
          type: 'ephemeris',
          ephemeris: eph,
          mode,
          brand,
        },
        token
      );
      return NextResponse.json({ success: true, draft });
    }

    if (action === 'generate_custom') {
      const prompt = String(body.prompt || '').trim();
      if (!prompt) {
        return NextResponse.json({ error: 'Ingresá una consigna para generar.' }, { status: 400 });
      }
      const brand = (body.brand as ContentBrand) || 'TravelApp';
      const kind =
        body.kind === 'ephemeris' || body.kind === 'informative' ? body.kind : 'commercial';
      const draft = await generateContentDraft(
        {
          type: 'custom',
          prompt,
          brand,
          kind,
          templateStyle: body.templateStyle as CardTemplateStyle | undefined,
        },
        token
      );
      return NextResponse.json({ success: true, draft });
    }

    if (action === 'save_config') {
      const saved = await saveContentStudioConfig(body.config || {}, token);
      return NextResponse.json({
        success: true,
        config: saved,
        upcomingEphemerides: getUpcomingEphemerides(saved.customEphemerides),
      });
    }

    if (action === 'discard_email') {
      const emailId = String(body.emailId || '');
      if (!emailId) return NextResponse.json({ error: 'emailId required' }, { status: 400 });
      await updateSourceEmail(emailId, { status: 'discarded' }, token);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 });
  } catch (err: any) {
    console.error('[ContentStudio Drafts POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error procesando solicitud.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  const token = authRes.idToken || undefined;
  try {
    const body = await req.json();
    const draftId = String(body.draftId || body.id || '');
    if (!draftId) {
      return NextResponse.json({ error: 'draftId is required' }, { status: 400 });
    }

    const partial = body.draft ? body.draft : body;
    delete partial.id;
    delete partial.draftId;

    const updated = await updateContentDraft(draftId, partial, token);
    if (!updated) {
      return NextResponse.json({ error: 'Borrador no encontrado.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, draft: updated });
  } catch (err: any) {
    console.error('[ContentStudio Drafts PATCH] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error actualizando borrador.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  const token = authRes.idToken || undefined;
  try {
    const { searchParams } = new URL(req.url);
    const draftId = searchParams.get('draftId');
    const emailId = searchParams.get('emailId');

    if (draftId) {
      await deleteContentDraft(draftId, token);
      return NextResponse.json({ success: true });
    }
    if (emailId) {
      await deleteSourceEmail(emailId, token);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'draftId o emailId requerido.' }, { status: 400 });
  } catch (err: any) {
    console.error('[ContentStudio Drafts DELETE] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error eliminando elemento.' },
      { status: 500 }
    );
  }
}
