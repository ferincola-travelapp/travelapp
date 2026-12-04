import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const MAX_UPLOAD_BYTES = Math.floor(4.5 * 1024 * 1024);
const STORAGE_PATH_REGEX =
  /^(users|drivers)\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_./-]+\.(jpg|jpeg|png|webp))$/i;

function jsonWithCors(body: any, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const authCheck = await requireAuth(req);
  if (authCheck.error) {
    return jsonWithCors(
      await authCheck.error.json().catch(() => ({ ok: false, error: 'No autorizado.' })),
      authCheck.error.status || 401
    );
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonWithCors({ ok: false, error: 'Cuerpo JSON inválido.' }, 400);
    }

    const rawPath = String(body.storagePath || '').trim().replace(/^\/+/, '');
    if (!rawPath || rawPath.includes('..') || rawPath.includes('//')) {
      return jsonWithCors({ ok: false, error: 'Ruta de almacenamiento inválida.' }, 400);
    }

    const pathMatch = rawPath.match(STORAGE_PATH_REGEX);
    if (!pathMatch) {
      return jsonWithCors(
        { ok: false, error: 'Ruta permitida solo bajo users/{uid}/... o drivers/{uid}/...' },
        400
      );
    }

    const targetUid = pathMatch[2];
    if (targetUid !== authCheck.user.uid && !authCheck.user.isAdmin) {
      return jsonWithCors(
        { ok: false, error: 'No tenés permiso para subir archivos en la carpeta de otro usuario.' },
        403
      );
    }

    const rawBase64 = String(body.base64 || '')
      .replace(/^data:[^;]+;base64,/i, '')
      .replace(/\s+/g, '');

    if (!rawBase64) {
      return jsonWithCors({ ok: false, error: 'Falta el contenido base64 de la imagen.' }, 400);
    }

    const rawBuffer = Buffer.from(rawBase64, 'base64');
    if (!rawBuffer.length) {
      return jsonWithCors({ ok: false, error: 'La imagen decodificada está vacía.' }, 400);
    }
    if (rawBuffer.length > MAX_UPLOAD_BYTES) {
      return jsonWithCors(
        { ok: false, error: 'La imagen supera el límite máximo permitido (4.5 MB).' },
        413
      );
    }

    let finalBuffer: Buffer = rawBuffer;
    let finalContentType = 'image/jpeg';
    try {
      const sharpMod = await import('sharp');
      const sharpFn = (sharpMod as any).default || sharpMod;
      finalBuffer = await sharpFn(rawBuffer)
        .rotate()
        .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer();
    } catch {
      const requestedType = String(body.contentType || '').trim().toLowerCase();
      finalContentType = /^image\/(jpeg|jpg|png|webp)$/i.test(requestedType)
        ? requestedType
        : 'image/jpeg';
    }

    const bucket =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'mvp-travelapp.firebasestorage.app';
    const uploadEndpoint = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      bucket
    )}/o?uploadType=media&name=${encodeURIComponent(rawPath)}`;

    const uploadRes = await fetch(uploadEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Firebase ${authCheck.idToken}`,
        'Content-Type': finalContentType,
      },
      body: new Uint8Array(finalBuffer),
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text().catch(() => '');
      return jsonWithCors(
        {
          ok: false,
          error: `Error al guardar en Firebase Storage (${uploadRes.status}): ${errText.slice(0, 200)}`,
        },
        uploadRes.status >= 400 && uploadRes.status < 600 ? uploadRes.status : 502
      );
    }

    const uploadData: any = await uploadRes.json().catch(() => ({}));
    const token = String(uploadData?.downloadTokens || '')
      .split(',')[0]
      ?.trim();
    const resBucket = String(uploadData?.bucket || bucket);
    const resName = String(uploadData?.name || rawPath);

    if (!token) {
      return jsonWithCors(
        { ok: false, error: 'Firebase Storage no devolvió token de descarga.' },
        502
      );
    }

    const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      resBucket
    )}/o/${encodeURIComponent(resName)}?alt=media&token=${encodeURIComponent(token)}`;

    return jsonWithCors({ ok: true, url: downloadUrl, bytes: finalBuffer.length }, 200);
  } catch (err: any) {
    return jsonWithCors(
      { ok: false, error: err?.message || 'Error interno al procesar la imagen.' },
      500
    );
  }
}
