// =============================================================================
// DRIVER PANIC SOS PUSH TO SUPERVISOR & GLOBAL ADMINS
// POST /api/safety/driver-panic-push
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import { adminAwareGetDoc, adminAwareGetDocs } from '@/lib/firebase-admin';
import { sendExpoPushNotifications } from '@/lib/broadcast-dispatcher';

export async function POST(req: NextRequest) {
  try {
    const authRes = await requireAuth(req);
    if (authRes.error) return authRes.error;

    const bearerToken = authRes.idToken;
    const body = await req.json();
    const {
      alertId,
      driverId,
      driverName,
      driverPhone,
      supervisorId,
      supervisorCode,
      vehicleInfo,
      vehiclePlate,
      driverLocation,
    } = body;

    if (!alertId || !driverId) {
      return NextResponse.json({ error: 'Missing alertId or driverId' }, { status: 400 });
    }

    if (authRes.user.uid !== String(driverId) && !authRes.user.isAdmin) {
      return NextResponse.json(
        { error: 'No autorizado para emitir SOS de otro conductor.' },
        { status: 403 }
      );
    }

    const alertSnap = await adminAwareGetDoc('safety_alerts', String(alertId), bearerToken).catch(() => null);
    if (!alertSnap?.exists || !alertSnap.data()) {
      return NextResponse.json({ error: 'Alerta de seguridad no encontrada.' }, { status: 404 });
    }
    const alertData = alertSnap.data();
    if (alertData.driverId !== String(driverId) && !authRes.user.isAdmin) {
      return NextResponse.json({ error: 'La alerta no corresponde al conductor.' }, { status: 403 });
    }

    const tokens: string[] = [];

    if (supervisorId) {
      const [supSnap, usrSnap] = await Promise.all([
        adminAwareGetDoc('supervisors', supervisorId).catch(() => ({ exists: false, data: () => null })),
        adminAwareGetDoc('users', supervisorId).catch(() => ({ exists: false, data: () => null })),
      ]);
      if (supSnap.exists) {
        const s = supSnap.data() || {};
        if (s.expoPushToken) tokens.push(s.expoPushToken);
        if (s.pushToken) tokens.push(s.pushToken);
      }
      if (usrSnap.exists) {
        const u = usrSnap.data() || {};
        if (u.supervisorPushToken) tokens.push(u.supervisorPushToken);
        else {
          if (u.expoPushToken) tokens.push(u.expoPushToken);
          if (u.pushToken) tokens.push(u.pushToken);
        }
      }
    }

    if (supervisorCode) {
      const cleanCode = String(supervisorCode).toUpperCase().trim();
      const [matchedUsers, matchedSups] = await Promise.all([
        adminAwareGetDocs('users', {
          where: [['supervisorCode', '==', cleanCode]],
        }).catch(() => ({ empty: true, docs: [] })),
        adminAwareGetDocs('supervisors', {
          where: [['supervisorCode', '==', cleanCode]],
        }).catch(() => ({ empty: true, docs: [] })),
      ]);

      matchedUsers.docs.forEach((d) => {
        const u = d.data() || {};
        if (u.supervisorPushToken) tokens.push(u.supervisorPushToken);
        if (u.expoPushToken) tokens.push(u.expoPushToken);
        if (u.pushToken) tokens.push(u.pushToken);
      });
      matchedSups.docs.forEach((d) => {
        const s = d.data() || {};
        if (s.supervisorPushToken) tokens.push(s.supervisorPushToken);
        if (s.expoPushToken) tokens.push(s.expoPushToken);
        if (s.pushToken) tokens.push(s.pushToken);
      });
    }

    // Siempre incluir tokens de Administradores Globales para que conductores directos alerten a Central
    try {
      const [adminFlagSnap, superAdminSnap] = await Promise.all([
        adminAwareGetDocs('users', { where: [['isAdmin', '==', true]] }).catch(() => ({ empty: true, docs: [] })),
        adminAwareGetDocs('users', { where: [['role', '==', 'super_admin']] }).catch(() => ({ empty: true, docs: [] })),
      ]);
      for (const d of [...adminFlagSnap.docs, ...superAdminSnap.docs]) {
        const u = d.data() || {};
        if (u.supervisorPushToken) tokens.push(u.supervisorPushToken);
        if (u.expoPushToken) tokens.push(u.expoPushToken);
        if (u.pushToken) tokens.push(u.pushToken);
      }
    } catch {
      // non-fatal
    }

    const uniqueTokens = Array.from(new Set(tokens));
    const locSuffix = driverLocation?.latitude
      ? ` GPS: ${Number(driverLocation.latitude).toFixed(4)}, ${Number(driverLocation.longitude).toFixed(4)}`
      : '';

    const pushRes =
      uniqueTokens.length > 0
        ? await sendExpoPushNotifications({
            tokens: uniqueTokens,
            title: '🚨 BOTÓN DE PÁNICO · CONDUCTOR EN EMERGENCIA',
            message: `${driverName || 'Conductor'}${driverPhone ? ` (${driverPhone})` : ''} activó SOS en ${vehicleInfo || 'vehículo'} (${vehiclePlate || 'S/D'}).${locSuffix}`,
            soundAlert: 'driver_alert',
            category: 'safety',
            data: {
              category: 'safety',
              type: 'driver_panic',
              alertId,
              driverId,
              driverName,
              driverPhone,
              supervisorId,
              supervisorCode,
              driverLocation,
            },
          })
        : { sent: 0, failed: 0 };

    return NextResponse.json({
      success: true,
      tokensTargeted: uniqueTokens.length,
      ...pushRes,
    });
  } catch (error: any) {
    console.error('[driver-panic-push] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal error' }, { status: 500 });
  }
}
