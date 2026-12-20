import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  adminAwareAddDoc,
  adminAwareDeleteDoc,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

// POST /api/hr/supervisor-status
// Permite a RRHH / Admin habilitar, aprobar (sin habilitar), rechazar/deshabilitar
// o dejar pendiente a un supervisor y sincronizar ese estado con su cuenta de usuario
// (users/{uid} y supervisors/{uid}) sin dejar documentos duplicados.
export async function POST(req: NextRequest) {
  const authCheck = await requireAdmin(req);
  if (authCheck.error) return authCheck.error;

  try {
    const body = await req.json().catch(() => ({}));
    const supervisorId = String(body?.supervisorId || '').trim();
    const action = String(body?.action || '').trim() as
      | 'approve'
      | 'approve_only'
      | 'reject'
      | 'pending';

    if (
      !supervisorId ||
      !['approve', 'approve_only', 'reject', 'pending'].includes(action)
    ) {
      return NextResponse.json(
        { ok: false, error: 'Parámetros inválidos (supervisorId y action requeridos).' },
        { status: 400 }
      );
    }

    const hasCommissionInput =
      body?.commissionRate !== undefined &&
      body?.commissionRate !== null &&
      body?.commissionRate !== '';
    let validatedCommissionRate: number | undefined;
    if (hasCommissionInput) {
      if (typeof body.commissionRate === 'boolean') {
        return NextResponse.json(
          { ok: false, error: 'El porcentaje de comisión debe estar entre 0 y 100.' },
          { status: 400 }
        );
      }
      const parsedRate = Number(body.commissionRate);
      if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
        return NextResponse.json(
          { ok: false, error: 'El porcentaje de comisión debe estar entre 0 y 100.' },
          { status: 400 }
        );
      }
      validatedCommissionRate = Math.round(parsedRate * 100) / 100;
    }

    const supSnap = await adminAwareGetDoc('supervisors', supervisorId, authCheck.idToken);
    if (!supSnap.exists || !supSnap.data()) {
      return NextResponse.json(
        { ok: false, error: 'Supervisor no encontrado.' },
        { status: 404 }
      );
    }

    const supData = supSnap.data() || {};
    const now = Date.now();
    const actor = authCheck.user.email || authCheck.user.uid;
    const effectiveCommissionRate =
      validatedCommissionRate !== undefined
        ? validatedCommissionRate
        : typeof supData.commissionRate === 'number' && Number.isFinite(supData.commissionRate)
          ? supData.commissionRate
          : 5;

    const existingPrefix =
      String(supData.lastName || supData.firstName || supData.fullName || 'SUP')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) || 'SUP';
    const code =
      supData.supervisorCode ||
      supData.referralCode ||
      `SUP-${existingPrefix}-${Math.floor(100 + Math.random() * 900)}`;

    const nextFields: Record<string, unknown> =
      action === 'approve'
        ? {
            status: 'active',
            isApproved: true,
            hrApproved: true,
            isEnabled: true,
            approvedAt: now,
            approvedBy: actor,
            enabledAt: now,
            enabledBy: actor,
            commissionRate: effectiveCommissionRate,
            commissionBase: 'platform_commission',
            commissionConfirmedAt: now,
            commissionConfirmedBy: actor,
            supervisorCode: code,
            referralCode: code,
            updatedAt: now,
          }
        : action === 'approve_only'
          ? {
              status: 'Aprobado',
              isApproved: false,
              hrApproved: true,
              isEnabled: false,
              hrApprovedAt: now,
              hrApprovedBy: actor,
              commissionRate: effectiveCommissionRate,
              commissionBase: 'platform_commission',
              supervisorCode: code,
              referralCode: code,
              updatedAt: now,
            }
          : action === 'reject'
            ? {
                status: 'Suspendido',
                isApproved: false,
                isEnabled: false,
                rejectedAt: now,
                rejectedBy: actor,
                commissionRate: effectiveCommissionRate,
                supervisorCode: code,
                referralCode: code,
                updatedAt: now,
              }
            : {
                status: 'Pendiente',
                isApproved: false,
                isEnabled: false,
                commissionRate: effectiveCommissionRate,
                supervisorCode: code,
                referralCode: code,
                updatedAt: now,
              };

    const supEmail = String(supData.email || '').trim().toLowerCase();

    // Resolver UID canónico: 1) authUid/uid en el doc, 2) users por email, 3) drivers por email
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
      ).catch(() => ({ empty: true, docs: [] as Array<{ id: string; data: () => Record<string, unknown> }> }));

      if (!usersSnap.empty) {
        syncedUserUid = usersSnap.docs[0].id;
      } else {
        const driversSnap = await adminAwareGetDocs(
          'drivers',
          {
            where: [['email', '==', supEmail]],
            limit: 1,
          },
          authCheck.idToken
        ).catch(() => ({ empty: true, docs: [] as Array<{ id: string; data: () => Record<string, unknown> }> }));

        if (!driversSnap.empty) {
          const drvData = driversSnap.docs[0].data() || {};
          const candidateUid = String(drvData.uid || driversSnap.docs[0].id || '').trim();
          if (candidateUid) {
            syncedUserUid = candidateUid;
          }
        }
      }
    }

    const resolvePreserveAdmin = async (uid: string): Promise<boolean> => {
      const uSnap = await adminAwareGetDoc('users', uid, authCheck.idToken).catch(() => null);
      const uData = uSnap?.exists ? uSnap.data() || {} : {};
      return Boolean(
        uData.isAdmin === true ||
          uData.is_owner === true ||
          ['admin', 'super_admin', 'superadmin', 'admin_global'].includes(
            String(uData.role || '').toLowerCase()
          )
      );
    };

    if (action === 'approve') {
      if (syncedUserUid) {
        await adminAwareSetDoc(
          'supervisors',
          syncedUserUid,
          {
            ...supData,
            ...nextFields,
            uid: syncedUserUid,
            authUid: syncedUserUid,
            supervisorCode: code,
            referralCode: code,
          },
          true,
          authCheck.idToken
        );

        if (syncedUserUid !== supervisorId) {
          await adminAwareDeleteDoc('supervisors', supervisorId, authCheck.idToken).catch(() => {});
        }

        const preserveAdmin = await resolvePreserveAdmin(syncedUserUid);
        await adminAwareSetDoc(
          'users',
          syncedUserUid,
          {
            uid: syncedUserUid,
            email: supEmail,
            firstName: supData.firstName || '',
            lastName: supData.lastName || '',
            name: supData.fullName || supData.name || 'Supervisor',
            phone: supData.phone || '',
            isSupervisor: true,
            supervisorCode: code,
            referralCode: code,
            commissionRate: effectiveCommissionRate,
            supervisorApprovalStatus: 'active',
            updatedAt: now,
            ...(preserveAdmin ? {} : { role: 'supervisor' }),
          },
          true,
          authCheck.idToken
        ).catch(() => {});
      } else {
        await adminAwareUpdateDoc('supervisors', supervisorId, nextFields, authCheck.idToken);
      }
    } else {
      await adminAwareUpdateDoc('supervisors', supervisorId, nextFields, authCheck.idToken);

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
              nextFields,
              authCheck.idToken
            ).catch(() => {});
          }
        }

        const preserveAdmin = await resolvePreserveAdmin(syncedUserUid);
        const userUpdate: Record<string, unknown> = {
          isSupervisor: false,
          supervisorApprovalStatus: nextFields.status,
          commissionRate: effectiveCommissionRate,
          updatedAt: now,
          ...(preserveAdmin ? {} : { role: 'passenger' }),
        };
        await adminAwareUpdateDoc('users', syncedUserUid, userUpdate, authCheck.idToken).catch(
          () => {}
        );
      }
    }

    const targetDocId = action === 'approve' && syncedUserUid ? syncedUserUid : supervisorId;
    const persistedSnap = await adminAwareGetDoc(
      'supervisors',
      targetDocId,
      authCheck.idToken
    ).catch(() => null);
    const persistedRate = Number(persistedSnap?.data()?.commissionRate);
    if (
      !persistedSnap?.exists ||
      !Number.isFinite(persistedRate) ||
      Math.abs(persistedRate - effectiveCommissionRate) > 0.001
    ) {
      console.error('[supervisor-status] Verification mismatch:', {
        targetDocId,
        expected: effectiveCommissionRate,
        persisted: persistedSnap?.data()?.commissionRate,
      });
      return NextResponse.json(
        {
          ok: false,
          error:
            'Error de verificación: la comisión persistida no coincide con la comisión confirmada.',
        },
        { status: 500 }
      );
    }

    await adminAwareAddDoc(
      'audit_logs',
      {
        action: 'supervisor_status_change',
        statusAction: action,
        supervisorId,
        targetSupervisorId: targetDocId,
        syncedUserUid,
        commissionRate: persistedRate,
        actor,
        createdAt: now,
      },
      authCheck.idToken
    ).catch(() => {});

    return NextResponse.json({
      ok: true,
      status: nextFields.status,
      isApproved: nextFields.isApproved,
      isEnabled: nextFields.isEnabled,
      commissionRate: persistedRate,
      targetSupervisorId: targetDocId,
      supervisorCode: code,
      syncedUserUid,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Error';
    console.error('[supervisor-status] Error:', errMsg);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el estado del supervisor.' },
      { status: 500 }
    );
  }
}
