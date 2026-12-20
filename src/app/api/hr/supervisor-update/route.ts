import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  adminAwareAddDoc,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/hr/supervisor-update
// Permite a RRHH / Admin editar en tiempo real los datos y la comisión individual
// (% sobre la comisión de la plataforma) de un supervisor en cualquier estado:
// Pendiente, Aprobado sin habilitar, Habilitado o Deshabilitado/Suspendido.
export async function POST(req: NextRequest) {
  const authCheck = await requireAdmin(req);
  if (authCheck.error) return authCheck.error;

  try {
    const body = await req.json().catch(() => ({}));
    const supervisorId = String(body?.supervisorId || '').trim();

    if (!supervisorId) {
      return NextResponse.json(
        { ok: false, error: 'Falta supervisorId.' },
        { status: 400 }
      );
    }

    const supSnap = await adminAwareGetDoc('supervisors', supervisorId, authCheck.idToken);
    if (!supSnap.exists || !supSnap.data()) {
      return NextResponse.json(
        { ok: false, error: 'Supervisor no encontrado.' },
        { status: 404 }
      );
    }

    const supData = (supSnap.data() || {}) as Record<string, unknown>;
    const now = Date.now();
    const actor = authCheck.user.email || authCheck.user.uid;
    const updates: Record<string, unknown> = { updatedAt: now };
    const userUpdates: Record<string, unknown> = {};

    const hasCommissionField =
      body?.commissionRate !== undefined && body?.commissionRate !== null && body?.commissionRate !== '';
    let normalizedRate: number | undefined;
    const previousCommissionRate =
      typeof supData.commissionRate === 'number' && Number.isFinite(supData.commissionRate)
        ? supData.commissionRate
        : 5;

    if (hasCommissionField) {
      if (typeof body.commissionRate === 'boolean') {
        return NextResponse.json(
          { ok: false, error: 'El porcentaje de comisión debe ser un número entre 0 y 100.' },
          { status: 400 }
        );
      }
      const parsedRate = Number(body.commissionRate);
      if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
        return NextResponse.json(
          { ok: false, error: 'El porcentaje de comisión debe ser un número entre 0 y 100.' },
          { status: 400 }
        );
      }
      normalizedRate = Math.round(parsedRate * 100) / 100;
      updates.commissionRate = normalizedRate;
      updates.commissionBase = 'platform_commission';
      updates.commissionUpdatedAt = now;
      updates.commissionUpdatedBy = actor;
      userUpdates.commissionRate = normalizedRate;
    }

    const hasFirstName = typeof body?.firstName === 'string';
    const hasLastName = typeof body?.lastName === 'string';
    if (hasFirstName || hasLastName) {
      const nextFirstName = hasFirstName
        ? body.firstName.trim()
        : String(supData.firstName || '').trim();
      const nextLastName = hasLastName
        ? body.lastName.trim()
        : String(supData.lastName || '').trim();
      const nextFullName = `${nextFirstName} ${nextLastName}`.trim();

      if (nextFullName) {
        updates.firstName = nextFirstName;
        updates.lastName = nextLastName;
        updates.fullName = nextFullName;
        updates.name = nextFullName;
        userUpdates.firstName = nextFirstName;
        userUpdates.lastName = nextLastName;
        userUpdates.name = nextFullName;
      }
    }

    if (typeof body?.phone === 'string') {
      const cleanPhone = body.phone.trim();
      updates.phone = cleanPhone;
      userUpdates.phone = cleanPhone;
    }

    if (typeof body?.address === 'string') {
      updates.address = body.address.trim();
    }

    if (typeof body?.contractNotes === 'string') {
      updates.contractNotes = body.contractNotes.trim();
    }

    if (typeof body?.isDriver === 'boolean') {
      updates.isDriver = body.isDriver;
    }

    const hasLinkedAuth = Boolean(supData.authUid || supData.hasAuthAccount);
    if (typeof body?.email === 'string' && !hasLinkedAuth) {
      const cleanEmail = body.email.trim().toLowerCase();
      if (!EMAIL_RE.test(cleanEmail)) {
        return NextResponse.json(
          { ok: false, error: 'El correo electrónico ingresado no es válido.' },
          { status: 400 }
        );
      }
      updates.email = cleanEmail;
    }

    await adminAwareUpdateDoc('supervisors', supervisorId, updates, authCheck.idToken);

    // Resolver UID vinculado para sincronizar en tiempo real con supervisors/{uid} y users/{uid}
    const supEmail = String(updates.email || supData.email || '').trim().toLowerCase();
    let syncedUserUid: string | null =
      String(supData.authUid || supData.uid || '').trim() || null;

    if (!syncedUserUid && supEmail) {
      const usersSnap = await adminAwareGetDocs(
        'users',
        {
          where: [['email', '==', supEmail]],
          limit: 1,
        },
        authCheck.idToken
      ).catch(() => ({
        empty: true,
        docs: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
      }));
      if (!usersSnap.empty) {
        syncedUserUid = usersSnap.docs[0].id;
      }
    }

    if (syncedUserUid) {
      if (syncedUserUid !== supervisorId) {
        const canonicalSupSnap = await adminAwareGetDoc(
          'supervisors',
          syncedUserUid,
          authCheck.idToken
        ).catch(() => null);
        if (canonicalSupSnap?.exists) {
          await adminAwareUpdateDoc(
            'supervisors',
            syncedUserUid,
            updates,
            authCheck.idToken
          ).catch(() => {});
        }
      }

      if (Object.keys(userUpdates).length > 0) {
        // Nunca modificar role, isAdmin ni isSupervisor en users/{uid}
        await adminAwareUpdateDoc(
          'users',
          syncedUserUid,
          {
            ...userUpdates,
            updatedAt: now,
          },
          authCheck.idToken
        ).catch(() => {});
      }
    }

    const commissionChanged =
      normalizedRate !== undefined && normalizedRate !== previousCommissionRate;
    let effectiveRate = normalizedRate !== undefined ? normalizedRate : previousCommissionRate;

    if (normalizedRate !== undefined) {
      const persistedSnap = await adminAwareGetDoc(
        'supervisors',
        supervisorId,
        authCheck.idToken
      ).catch(() => null);
      const persistedRate = Number(persistedSnap?.data()?.commissionRate);
      if (
        !persistedSnap?.exists ||
        !Number.isFinite(persistedRate) ||
        Math.abs(persistedRate - normalizedRate) > 0.001
      ) {
        console.error('[supervisor-update] Verification mismatch:', {
          supervisorId,
          expected: normalizedRate,
          persisted: persistedSnap?.data()?.commissionRate,
        });
        return NextResponse.json(
          {
            ok: false,
            error:
              'Error de verificación: la comisión persistida no coincide con la comisión enviada.',
          },
          { status: 500 }
        );
      }
      effectiveRate = persistedRate;
    }

    await adminAwareAddDoc(
      'audit_logs',
      {
        action: commissionChanged ? 'supervisor_commission_update' : 'supervisor_profile_update',
        supervisorId,
        syncedUserUid,
        previousCommissionRate,
        newCommissionRate: effectiveRate,
        updatedBy: actor,
        createdAt: now,
      },
      authCheck.idToken
    ).catch(() => {});

    return NextResponse.json({
      ok: true,
      supervisorId,
      commissionRate: effectiveRate,
      updatedAt: now,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Error';
    console.error('[supervisor-update] Error:', errMsg);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el supervisor.' },
      { status: 500 }
    );
  }
}
