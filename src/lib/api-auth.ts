import { NextRequest, NextResponse } from 'next/server';
import {
  getAdminAuth,
  adminAwareGetDoc,
  adminAwareGetDocs,
} from '@/lib/firebase-admin';

export interface VerifiedUser {
  uid: string;
  email?: string;
  isAdmin: boolean;
  isSupervisor: boolean;
  role: string;
}

const MASTER_ADMIN_EMAILS = ['fernando@travelapp.ar', 'ferincola@gmail.com'];

async function resolveUserRoles(
  uid: string,
  email?: string,
  claims?: Record<string, any>,
  idToken?: string
): Promise<{ isAdmin: boolean; isSupervisor: boolean; role: string }> {
  let isAdmin = Boolean(
    claims?.admin === true ||
      claims?.role === 'super_admin' ||
      claims?.role === 'admin'
  );
  let isSupervisor = Boolean(claims?.supervisor === true || claims?.role === 'supervisor');
  let role = String(claims?.role || 'passenger');

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (normalizedEmail && MASTER_ADMIN_EMAILS.includes(normalizedEmail)) {
    isAdmin = true;
    role = 'super_admin';
  }

  try {
    const userSnap = await adminAwareGetDoc('users', uid, idToken).catch(() => null);
    if (userSnap?.exists && userSnap.data()) {
      const u = userSnap.data();
      const uRole = String(u.role || u.rol || '').toLowerCase();
      if (
        u.isAdmin === true ||
        u.is_owner === true ||
        uRole === 'admin' ||
        uRole === 'super_admin' ||
        uRole === 'superadmin' ||
        uRole === 'admin_global'
      ) {
        isAdmin = true;
        role = uRole === 'super_admin' || uRole === 'superadmin' ? 'super_admin' : 'admin';
      } else if (u.isSupervisor === true || uRole === 'supervisor') {
        isSupervisor = true;
        if (!isAdmin) role = 'supervisor';
      } else if (uRole && role === 'passenger') {
        role = uRole;
      }
    }
  } catch {
    // non-fatal
  }

  if (!isSupervisor && !isAdmin) {
    try {
      const supSnap = await adminAwareGetDoc('supervisors', uid, idToken).catch(() => null);
      if (supSnap?.exists && supSnap.data()?.status !== 'Suspendido') {
        isSupervisor = true;
        role = 'supervisor';
      }
    } catch {
      // non-fatal
    }
  }

  if (!isAdmin && normalizedEmail) {
    try {
      const staffSnap = await adminAwareGetDocs(
        'staff_users',
        { where: [['email', '==', normalizedEmail]], limit: 1 },
        idToken
      ).catch(() => null);
      if (staffSnap && !staffSnap.empty) {
        const s = staffSnap.docs[0].data() || {};
        if (s.active !== false) {
          const sRole = String(s.role || '').toLowerCase();
          if (sRole === 'super_admin' || sRole === 'superadmin' || sRole === 'admin') {
            isAdmin = true;
            role = sRole === 'super_admin' || sRole === 'superadmin' ? 'super_admin' : 'admin';
          } else if (sRole === 'operator' || sRole === 'operador') {
            isAdmin = true;
            role = 'operator';
          } else if (sRole === 'supervisor') {
            isSupervisor = true;
            role = 'supervisor';
          }
        }
      }
    } catch {
      // non-fatal
    }
  }

  return { isAdmin, isSupervisor, role };
}

/**
 * Verifies a Firebase ID token from the `Authorization: Bearer <token>` header.
 * Rejects anonymous and disabled accounts. Resolves authoritative roles.
 */
export async function requireAuth(
  req: NextRequest
): Promise<{ user: VerifiedUser; idToken: string; error?: never } | { user?: never; idToken?: never; error: NextResponse }> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      error: NextResponse.json(
        { error: 'No autorizado: falta token de autenticación (Bearer).' },
        { status: 401 }
      ),
    };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return {
      error: NextResponse.json(
        { error: 'No autorizado: token vacío.' },
        { status: 401 }
      ),
    };
  }

  try {
    const adminAuth = getAdminAuth();
    if (adminAuth) {
      const decoded = await adminAuth.verifyIdToken(idToken, true);
      if (decoded.firebase?.sign_in_provider === 'anonymous') {
        return {
          error: NextResponse.json(
            { error: 'No autorizado: cuentas anónimas no permitidas.' },
            { status: 401 }
          ),
        };
      }
      const roles = await resolveUserRoles(decoded.uid, decoded.email, decoded, idToken);
      return {
        idToken,
        user: {
          uid: decoded.uid,
          email: decoded.email,
          ...roles,
        },
      };
    }

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) {
      return {
        error: NextResponse.json(
          { error: 'Error de configuración: falta NEXT_PUBLIC_FIREBASE_API_KEY.' },
          { status: 500 }
        ),
      };
    }

    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!res.ok) {
      return {
        error: NextResponse.json(
          { error: 'No autorizado: token inválido o expirado.' },
          { status: 401 }
        ),
      };
    }

    const data = await res.json();
    const userRecord = data?.users?.[0];
    if (!userRecord?.localId || userRecord.disabled === true) {
      return {
        error: NextResponse.json(
          { error: 'No autorizado: usuario inválido o deshabilitado.' },
          { status: 401 }
        ),
      };
    }

    const isAnon =
      !userRecord.email &&
      !userRecord.phoneNumber &&
      (!Array.isArray(userRecord.providerUserInfo) || userRecord.providerUserInfo.length === 0);
    if (isAnon) {
      return {
        error: NextResponse.json(
          { error: 'No autorizado: cuentas anónimas no permitidas.' },
          { status: 401 }
        ),
      };
    }

    const roles = await resolveUserRoles(userRecord.localId, userRecord.email, undefined, idToken);
    return {
      idToken,
      user: {
        uid: userRecord.localId,
        email: userRecord.email,
        ...roles,
      },
    };
  } catch (err) {
    console.error('[api-auth] Error verificando token:', err);
    return {
      error: NextResponse.json(
        { error: 'No autorizado: token inválido o expirado.' },
        { status: 401 }
      ),
    };
  }
}

export async function requireAdmin(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.error) return auth;
  if (!auth.user.isAdmin) {
    return {
      error: NextResponse.json(
        { error: 'Acceso denegado: se requieren permisos de Administrador.' },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function requireSupervisorOrAdmin(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.error) return auth;
  if (!auth.user.isAdmin && !auth.user.isSupervisor) {
    return {
      error: NextResponse.json(
        { error: 'Acceso denegado: se requieren permisos de Supervisor o Administrador.' },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function requireDriverOrAdmin(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.error) return auth;
  if (auth.user.isAdmin) return auth;

  const driverSnap = await adminAwareGetDoc('drivers', auth.user.uid, auth.idToken).catch(() => null);
  const d = driverSnap?.exists ? driverSnap.data() : null;
  const approved = Boolean(
    d &&
      d.isSuspended !== true &&
      (['Activo', 'active', 'approved'].includes(String(d.status || '')) || d.isApproved === true)
  );
  if (!approved) {
    return {
      error: NextResponse.json(
        { error: 'Acceso denegado: conductor no habilitado o suspendido.' },
        { status: 403 }
      ),
    };
  }
  return auth;
}
