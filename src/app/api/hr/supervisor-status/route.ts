import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  getAdminAuth,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

// POST /api/hr/supervisor-status
// Permite a RRHH / Admin habilitar, deshabilitar o dejar pendiente a un supervisor
// y sincronizar ese estado con su cuenta de usuario (users/{uid} y supervisors/{uid}).
export async function POST(req: NextRequest) {
  const authCheck = await requireAdmin(req);
  if (authCheck.error) return authCheck.error;

  try {
    const body = await req.json().catch(() => ({}));
    const supervisorId = String(body?.supervisorId || '').trim();
    const action = String(body?.action || '').trim() as 'approve' | 'reject' | 'pending';

    if (!supervisorId || !['approve', 'reject', 'pending'].includes(action)) {
      return NextResponse.json(
        { ok: false, error: 'Parámetros inválidos (supervisorId y action requeridos).' },
        { status: 400 }
      );
    }

    const supSnap = await adminAwareGetDoc('supervisors', supervisorId);
    if (!supSnap.exists || !supSnap.data()) {
      return NextResponse.json(
        { ok: false, error: 'Supervisor no encontrado.' },
        { status: 404 }
      );
    }

    const supData = supSnap.data() || {};
    const now = Date.now();
    const actor = authCheck.user.email || authCheck.user.uid;

    const existingPrefix = String(supData.lastName || supData.firstName || supData.fullName || 'SUP')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'SUP';
    const code =
      supData.supervisorCode ||
      supData.referralCode ||
      `SUP-${existingPrefix}-${Math.floor(100 + Math.random() * 900)}`;

    const nextFields: Record<string, any> =
      action === 'approve'
        ? {
            status: 'active',
            isApproved: true,
            approvedAt: now,
            approvedBy: actor,
            supervisorCode: code,
            referralCode: code,
            updatedAt: now,
          }
        : action === 'reject'
          ? {
              status: 'Suspendido',
              isApproved: false,
              rejectedAt: now,
              rejectedBy: actor,
              supervisorCode: code,
              referralCode: code,
              updatedAt: now,
            }
          : {
              status: 'Pendiente',
              isApproved: false,
              supervisorCode: code,
              referralCode: code,
              updatedAt: now,
            };

    await adminAwareUpdateDoc('supervisors', supervisorId, nextFields);

    let syncedUserUid: string | null = null;
    const supEmail = String(supData.email || '').trim().toLowerCase();

    if (supEmail) {
      const usersSnap = await adminAwareGetDocs('users', {
        where: [['email', '==', supEmail]],
        limit: 1,
      }).catch(() => ({ empty: true, docs: [] as Array<{ id: string; data: () => any }> }));

      if (!usersSnap.empty) {
        const userDoc = usersSnap.docs[0];
        const uData = userDoc.data() || {};
        syncedUserUid = userDoc.id;

        if (syncedUserUid !== supervisorId) {
          await adminAwareSetDoc(
            'supervisors',
            syncedUserUid,
            {
              ...supData,
              ...nextFields,
              uid: syncedUserUid,
              supervisorCode: code,
              referralCode: code,
            },
            true
          ).catch(() => {});
        }

        const userUpdate: Record<string, any> = {
          isSupervisor: action === 'approve',
          supervisorCode: code,
          referralCode: code,
          updatedAt: now,
        };
        const preserveAdmin =
          uData.isAdmin === true ||
          ['admin', 'super_admin', 'superadmin', 'admin_global'].includes(
            String(uData.role || '').toLowerCase()
          );
        if (!preserveAdmin) {
          userUpdate.role = action === 'approve' ? 'supervisor' : 'passenger';
        }

        await adminAwareUpdateDoc('users', syncedUserUid, userUpdate).catch(() => {});
      } else {
        const adminAuth = getAdminAuth();
        const authUser = adminAuth
          ? await adminAuth.getUserByEmail(supEmail).catch(() => null)
          : null;
        if (authUser?.uid) {
          syncedUserUid = authUser.uid;
          if (syncedUserUid !== supervisorId) {
            await adminAwareSetDoc(
              'supervisors',
              syncedUserUid,
              {
                ...supData,
                ...nextFields,
                uid: syncedUserUid,
                supervisorCode: code,
                referralCode: code,
              },
              true
            ).catch(() => {});
          }
          await adminAwareSetDoc(
            'users',
            syncedUserUid,
            {
              uid: syncedUserUid,
              email: supEmail,
              name: supData.fullName || supData.name || authUser.displayName || 'Supervisor',
              phone: supData.phone || '',
              role: action === 'approve' ? 'supervisor' : 'passenger',
              isSupervisor: action === 'approve',
              supervisorCode: code,
              referralCode: code,
              updatedAt: now,
            },
            true
          ).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      ok: true,
      status: nextFields.status,
      isApproved: nextFields.isApproved,
      supervisorCode: code,
      syncedUserUid,
    });
  } catch (err: any) {
    console.error('[supervisor-status] Error:', err);
    return NextResponse.json(
      { ok: false, error: 'No se pudo actualizar el estado del supervisor.' },
      { status: 500 }
    );
  }
}
