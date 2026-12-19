import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  adminAwareGetDoc,
  adminAwareUpdateDoc,
  getAdminApp,
} from '@/lib/firebase-admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/hr/supervisor-password-reset
// Permite a RRHH / Admin enviar correo automático de recuperación (mode: 'email')
// o resetear la contraseña de forma manual directa (mode: 'manual', requiere Admin SDK).
export async function POST(req: NextRequest) {
  const authCheck = await requireAdmin(req);
  if (authCheck.error) return authCheck.error;

  try {
    const body = await req.json().catch(() => ({}));
    const supervisorId = String(body?.supervisorId || '').trim();
    const mode = String(body?.mode || '').trim() as 'email' | 'manual';
    const rawEmail = String(body?.email || '').trim().toLowerCase();
    const newPassword =
      typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (mode !== 'email' && mode !== 'manual') {
      return NextResponse.json(
        { ok: false, error: 'Modo inválido. Debe ser "email" o "manual".' },
        { status: 400 }
      );
    }

    let supData: Record<string, unknown> = {};
    let resolvedEmail = rawEmail;
    let resolvedAuthUid = '';
    let resolvedFullName = '';

    if (supervisorId) {
      const supSnap = await adminAwareGetDoc(
        'supervisors',
        supervisorId,
        authCheck.idToken
      ).catch(() => null);
      if (supSnap?.exists && supSnap.data()) {
        supData = supSnap.data() as Record<string, unknown>;
        if (!resolvedEmail) {
          resolvedEmail = String(supData.email || '').trim().toLowerCase();
        }
        resolvedAuthUid = String(supData.authUid || supData.uid || '').trim();
        resolvedFullName = String(
          supData.fullName ||
            supData.name ||
            `${String(supData.firstName || '')} ${String(supData.lastName || '')}`.trim()
        ).trim();
      }
    }

    if (!EMAIL_RE.test(resolvedEmail)) {
      return NextResponse.json(
        { ok: false, error: 'Ingresá un correo electrónico válido.' },
        { status: 400 }
      );
    }

    const now = Date.now();
    const actor = authCheck.user.email || authCheck.user.uid;

    // ─── MODO 1: ENVÍO AUTOMÁTICO DE CORREO DE RECUPERACIÓN ───────────────────
    if (mode === 'email') {
      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Error de configuración: falta NEXT_PUBLIC_FIREBASE_API_KEY.',
          },
          { status: 500 }
        );
      }

      const oobRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Locale': 'es',
          },
          body: JSON.stringify({
            requestType: 'PASSWORD_RESET',
            email: resolvedEmail,
          }),
        }
      );

      if (!oobRes.ok) {
        const errData = await oobRes.json().catch(() => ({}));
        const code = String(errData?.error?.message || '').toUpperCase();
        if (code.includes('EMAIL_NOT_FOUND')) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'Este correo todavía no tiene una cuenta de acceso en Firebase Auth.',
            },
            { status: 404 }
          );
        }
        if (code.includes('TOO_MANY_ATTEMPTS')) {
          return NextResponse.json(
            {
              ok: false,
              error:
                'Demasiados intentos. Esperá unos minutos antes de reenviar el correo.',
            },
            { status: 429 }
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: 'No se pudo enviar el correo de recuperación.',
          },
          { status: 400 }
        );
      }

      if (supervisorId && Object.keys(supData).length > 0) {
        await adminAwareUpdateDoc(
          'supervisors',
          supervisorId,
          {
            lastPasswordResetAt: now,
            lastPasswordResetBy: actor,
            lastPasswordResetMode: 'email',
            updatedAt: now,
          },
          authCheck.idToken
        ).catch(() => {});
      }

      return NextResponse.json({
        ok: true,
        mode: 'email',
        message: `Enviamos el enlace de recuperación a ${resolvedEmail}.`,
      });
    }

    // ─── MODO 2: CAMBIO MANUAL DIRECTO DESDE RRHH (ADMIN SDK) ─────────────────
    if (newPassword.length < 6) {
      return NextResponse.json(
        {
          ok: false,
          error: 'La nueva contraseña debe tener al menos 6 caracteres.',
        },
        { status: 400 }
      );
    }

    const adminApp = getAdminApp();
    if (!adminApp) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAvailable: true,
          error:
            'El cambio manual directo requiere FIREBASE_SERVICE_ACCOUNT_JSON configurado en el servidor. Podés usar "Enviar correo de recuperación" que funciona de inmediato.',
        },
        { status: 501 }
      );
    }

    const projectId =
      adminApp.options.projectId ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      process.env.GOOGLE_CLOUD_PROJECT;
    const credential = adminApp.options.credential;
    if (!projectId || !credential || typeof credential.getAccessToken !== 'function') {
      return NextResponse.json(
        {
          ok: false,
          fallbackAvailable: true,
          error:
            'El cambio manual directo requiere FIREBASE_SERVICE_ACCOUNT_JSON configurado en el servidor. Podés usar "Enviar correo de recuperación" que funciona de inmediato.',
        },
        { status: 501 }
      );
    }

    const { access_token: accessToken } = await credential.getAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo obtener token de administrador para actualizar la clave.' },
        { status: 500 }
      );
    }

    const baseUrl = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}`;
    const authHeaders = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    };

    let targetUid = '';
    let createdAccount = false;

    if (resolvedAuthUid) {
      const lookupByUidRes = await fetch(`${baseUrl}/accounts:lookup`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ localId: [resolvedAuthUid] }),
      });
      if (lookupByUidRes.ok) {
        const lookupData = await lookupByUidRes.json().catch(() => ({}));
        targetUid = String(lookupData?.users?.[0]?.localId || '').trim();
      }
    }

    if (!targetUid) {
      const lookupByEmailRes = await fetch(`${baseUrl}/accounts:lookup`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ email: [resolvedEmail] }),
      });
      if (!lookupByEmailRes.ok) {
        const errText = await lookupByEmailRes.text().catch(() => '');
        throw new Error(`Identity Toolkit lookup failed (${lookupByEmailRes.status}): ${errText.slice(0, 200)}`);
      }
      const lookupData = await lookupByEmailRes.json().catch(() => ({}));
      targetUid = String(lookupData?.users?.[0]?.localId || '').trim();
    }

    if (targetUid) {
      const updateRes = await fetch(`${baseUrl}/accounts:update`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          localId: targetUid,
          password: newPassword,
        }),
      });
      if (!updateRes.ok) {
        const errText = await updateRes.text().catch(() => '');
        throw new Error(`Identity Toolkit update failed (${updateRes.status}): ${errText.slice(0, 200)}`);
      }
    } else {
      const createRes = await fetch(`${baseUrl}/accounts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          email: resolvedEmail,
          password: newPassword,
          ...(resolvedFullName ? { displayName: resolvedFullName } : {}),
        }),
      });
      if (!createRes.ok) {
        const errText = await createRes.text().catch(() => '');
        throw new Error(`Identity Toolkit create failed (${createRes.status}): ${errText.slice(0, 200)}`);
      }
      const createdData = await createRes.json().catch(() => ({}));
      targetUid = String(createdData?.localId || '').trim();
      if (!targetUid) {
        throw new Error('Identity Toolkit create did not return localId');
      }
      createdAccount = true;
    }

    if (supervisorId && Object.keys(supData).length > 0) {
      await adminAwareUpdateDoc(
        'supervisors',
        supervisorId,
        {
          authUid: targetUid,
          hasAuthAccount: true,
          lastPasswordResetAt: now,
          lastPasswordResetBy: actor,
          lastPasswordResetMode: 'manual',
          updatedAt: now,
        },
        authCheck.idToken
      ).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      mode: 'manual',
      createdAccount,
      message: createdAccount
        ? `Se creó la cuenta de acceso para ${resolvedEmail} con la nueva contraseña.`
        : `Contraseña actualizada correctamente para ${resolvedEmail}.`,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Error';
    console.error('[supervisor-password-reset] Error:', errMsg);
    return NextResponse.json(
      { ok: false, error: 'No se pudo procesar el reseteo de contraseña.' },
      { status: 500 }
    );
  }
}
