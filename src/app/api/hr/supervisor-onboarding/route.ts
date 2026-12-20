import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareAddDoc,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function ensureAuthAccount(
  email: string,
  password: string,
  fullName: string
): Promise<
  | { ok: true; uid: string; created: boolean }
  | { ok: false; status: number; error: string }
> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: 'Error de configuración: falta NEXT_PUBLIC_FIREBASE_API_KEY.',
    };
  }

  const signUpRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    }
  );

  if (signUpRes.ok) {
    const signUpData = await signUpRes.json().catch(() => ({}));
    const uid = String(signUpData?.localId || '').trim();
    const idToken = String(signUpData?.idToken || '').trim();
    if (!uid) {
      return {
        ok: false,
        status: 500,
        error: 'No se pudo obtener el identificador de cuenta.',
      };
    }

    if (idToken) {
      await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken,
            displayName: fullName,
            returnSecureToken: false,
          }),
        }
      ).catch(() => {});
    }

    return { ok: true, uid, created: true };
  }

  const errPayload = await signUpRes.json().catch(() => ({}));
  const rawMessage = String(errPayload?.error?.message || '').toUpperCase();

  if (rawMessage.includes('EMAIL_EXISTS')) {
    const signInRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          returnSecureToken: true,
        }),
      }
    );

    if (signInRes.ok) {
      const signInData = await signInRes.json().catch(() => ({}));
      const uid = String(signInData?.localId || '').trim();
      if (uid) {
        return { ok: true, uid, created: false };
      }
    }

    return {
      ok: false,
      status: 409,
      error:
        'Este correo ya está registrado en TravelApp. Si es tu cuenta, ingresá tu contraseña actual o utilizá otro correo.',
    };
  }

  if (rawMessage.includes('WEAK_PASSWORD')) {
    return {
      ok: false,
      status: 400,
      error: 'La contraseña es demasiado débil. Usá al menos 6 caracteres.',
    };
  }

  if (rawMessage.includes('INVALID_EMAIL')) {
    return {
      ok: false,
      status: 400,
      error: 'Ingresá un correo electrónico válido.',
    };
  }

  if (rawMessage.includes('TOO_MANY_ATTEMPTS')) {
    return {
      ok: false,
      status: 429,
      error: 'Demasiados intentos. Esperá unos minutos y volvé a probar.',
    };
  }

  return {
    ok: false,
    status: 400,
    error: 'No se pudo crear la cuenta de acceso. Verificá los datos ingresados.',
  };
}

// POST /api/hr/supervisor-onboarding
// Registra una solicitud de alta de Supervisor desde /onboarding/supervisores (privada)
// o desde /descargas/supervisores (legacy), dejándola visible en RRHH (SupervisorsTab)
// en estado "Pendiente" para su aprobación.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawSource = String(body?.source || '').trim();
    const isPrivateOnboarding =
      rawSource === 'landing_onboarding_supervisores' ||
      body?.password !== undefined ||
      body?.confirmPassword !== undefined;
    const effectiveSource = isPrivateOnboarding
      ? 'landing_onboarding_supervisores'
      : 'landing_descargas_supervisores';

    const rawFirstName = String(body?.firstName || '').trim();
    const rawLastName = String(body?.lastName || '').trim();
    const rawFullName = String(body?.fullName || '').trim();
    const cleanEmail = String(body?.email || '').trim().toLowerCase();
    const phone = String(body?.phone || '').trim();
    const address = String(body?.address || '').trim();
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword =
      typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';

    let firstName = rawFirstName;
    let lastName = rawLastName;
    let fullName = `${rawFirstName} ${rawLastName}`.trim();

    if (!isPrivateOnboarding && !firstName && rawFullName) {
      const parts = rawFullName.split(/\s+/).filter(Boolean);
      firstName = parts[0] || rawFullName;
      lastName = parts.slice(1).join(' ');
      fullName = rawFullName;
    }

    if (isPrivateOnboarding) {
      if (firstName.length < 2) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá tu nombre (mínimo 2 caracteres).' },
          { status: 400 }
        );
      }
      if (lastName.length < 2) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá tu apellido (mínimo 2 caracteres).' },
          { status: 400 }
        );
      }
      if (phone.replace(/\D/g, '').length < 6) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá un número de teléfono válido.' },
          { status: 400 }
        );
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá un correo electrónico válido.' },
          { status: 400 }
        );
      }
      if (password.length < 6) {
        return NextResponse.json(
          { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' },
          { status: 400 }
        );
      }
      if (password !== confirmPassword) {
        return NextResponse.json(
          { ok: false, error: 'Las contraseñas no coinciden.' },
          { status: 400 }
        );
      }
    } else {
      if (fullName.length < 3) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Ingresá tu nombre y apellido completo (mínimo 3 caracteres).',
          },
          { status: 400 }
        );
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá un correo electrónico válido.' },
          { status: 400 }
        );
      }
      if (phone.replace(/\D/g, '').length < 6) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Ingresá un número de teléfono o WhatsApp válido.',
          },
          { status: 400 }
        );
      }
      if (address.length < 4) {
        return NextResponse.json(
          { ok: false, error: 'Ingresá tu domicilio completo.' },
          { status: 400 }
        );
      }
    }

    const existingSnap = await adminAwareGetDocs('supervisors', {
      where: [['email', '==', cleanEmail]],
      limit: 1,
    }).catch(() => ({
      empty: true,
      docs: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
    }));

    const existingDoc = !existingSnap.empty ? existingSnap.docs[0] : null;
    const existingData = existingDoc?.data() || {};
    const existingStatus = String(existingData.status || '');
    const existingCode =
      existingData.referralCode || existingData.supervisorCode || '';

    if (
      existingDoc &&
      (existingStatus === 'active' || existingStatus === 'Activo') &&
      existingData.isApproved !== false
    ) {
      return NextResponse.json({
        ok: true,
        alreadyActive: true,
        id: existingDoc.id,
        referralCode: existingCode,
        status: existingStatus,
        message:
          'Tu correo ya se encuentra autorizado como Supervisor en TravelApp.',
      });
    }

    let authUid: string | null = null;
    if (isPrivateOnboarding) {
      const authResult = await ensureAuthAccount(cleanEmail, password, fullName);
      if (!authResult.ok) {
        return NextResponse.json(
          { ok: false, error: authResult.error },
          { status: authResult.status }
        );
      }
      authUid = authResult.uid;
    }

    const now = Date.now();

    if (authUid) {
      const userSnap = await adminAwareGetDoc('users', authUid).catch(() => null);
      if (!userSnap?.exists) {
        await adminAwareSetDoc(
          'users',
          authUid,
          {
            uid: authUid,
            firstName,
            lastName,
            name: fullName,
            displayName: fullName,
            customerName: fullName,
            email: cleanEmail,
            phone,
            role: 'passenger',
            isSupervisor: false,
            supervisorApprovalStatus: 'Pendiente',
            source: effectiveSource,
            createdAt: now,
            updatedAt: now,
          },
          true
        );
      } else {
        const existingUser = userSnap.data() || {};
        await adminAwareSetDoc(
          'users',
          authUid,
          {
            firstName,
            lastName,
            phone: phone || existingUser.phone || '',
            supervisorApprovalStatus: 'Pendiente',
            updatedAt: now,
          },
          true
        );
      }
    }

    if (existingDoc) {
      const keepApprovedState = existingStatus === 'Aprobado' || existingData.hrApproved === true;
      await adminAwareUpdateDoc('supervisors', existingDoc.id, {
        firstName,
        lastName,
        fullName,
        name: fullName,
        phone,
        ...(address ? { address } : {}),
        ...(authUid ? { authUid, hasAuthAccount: true } : {}),
        status: keepApprovedState ? 'Aprobado' : 'Pendiente',
        isApproved: false,
        isEnabled: false,
        ...(keepApprovedState ? { hrApproved: true } : {}),
        source: effectiveSource,
        updatedAt: now,
      });

      return NextResponse.json({
        ok: true,
        updated: true,
        id: existingDoc.id,
        referralCode: existingCode,
        status: keepApprovedState ? 'Aprobado' : 'Pendiente',
        message: keepApprovedState
          ? 'Actualizamos tus datos en RRHH. Tu solicitud sigue aprobada y aguarda habilitación final.'
          : 'Actualizamos tu solicitud en RRHH. Queda pendiente de autorización.',
      });
    }

    const prefix =
      (lastName || firstName)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'SUP';
    const code = `SUP-${prefix}-${Math.floor(100 + Math.random() * 900)}`;

    // Se usa ID automático (NO authUid) mientras está Pendiente para evitar que
    // reglas existentes de Firestore reconozcan al postulante como supervisor activo.
    const created = await adminAwareAddDoc('supervisors', {
      firstName,
      lastName,
      fullName,
      name: fullName,
      email: cleanEmail,
      phone,
      ...(address ? { address } : {}),
      ...(authUid ? { authUid, hasAuthAccount: true } : {}),
      isDriver: false,
      commissionRate: 5,
      commissionBase: 'platform_commission',
      referralCode: code,
      supervisorCode: code,
      role: 'supervisor',
      status: 'Pendiente',
      isApproved: false,
      isEnabled: false,
      source: effectiveSource,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(
      {
        ok: true,
        id: created.id,
        referralCode: code,
        status: 'Pendiente',
        message:
          'Solicitud recibida por RRHH. Quedó pendiente de autorización.',
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Error';
    console.error('[supervisor-onboarding] Error:', errMsg);
    return NextResponse.json(
      {
        ok: false,
        error: 'No se pudo registrar la solicitud. Intentá nuevamente.',
      },
      { status: 500 }
    );
  }
}
