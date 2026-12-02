// =============================================================================
// TRIP DISPATCH PUSH TO NEARBY APPROVED DRIVERS
// POST /api/trips/dispatch-push
// Envía notificación Push de prioridad máxima a los conductores online aprobados
// dentro del radio operativo cuando el pasajero crea un viaje en estado 'searching'.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import { adminAwareGetDoc, adminAwareGetDocs } from '@/lib/firebase-admin';
import { sendExpoPushNotifications } from '@/lib/broadcast-dispatcher';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const tripId = String(body?.tripId || '').trim();
    if (!tripId) {
      return NextResponse.json({ error: 'tripId es requerido' }, { status: 400 });
    }

    const tripSnap = await adminAwareGetDoc('trips', tripId, authRes.idToken);
    if (!tripSnap.exists || !tripSnap.data()) {
      return NextResponse.json({ error: 'Viaje no encontrado' }, { status: 404 });
    }

    const trip = tripSnap.data();
    const isOwner = trip.passengerId === authRes.user.uid || trip.userId === authRes.user.uid;
    if (!isOwner && !authRes.user.isAdmin) {
      return NextResponse.json({ error: 'No autorizado para despachar este viaje' }, { status: 403 });
    }

    if (trip.status !== 'searching') {
      return NextResponse.json({ success: true, sent: 0, reason: 'trip_not_searching' });
    }

    const driversSnap = await adminAwareGetDocs('drivers', {
      where: [['isOnline', '==', true]],
    });

    const rejectedBy = Array.isArray(trip.rejectedBy) ? trip.rejectedBy : [];
    const isCash = !trip.paymentMethod || String(trip.paymentMethod).toLowerCase() === 'efectivo';
    const originLat = Number(trip.originCoords?.latitude);
    const originLng = Number(trip.originCoords?.longitude);
    const hasOrigin = Number.isFinite(originLat) && Number.isFinite(originLng);

    const tokens: string[] = [];

    for (const dDoc of driversSnap.docs) {
      if (rejectedBy.includes(dDoc.id)) continue;
      const d = dDoc.data() || {};

      const isApproved =
        d.isSuspended !== true &&
        (['Activo', 'active', 'approved'].includes(String(d.status || '')) ||
          d.isApproved === true);
      if (!isApproved) continue;

      const commBal = Number(d.currentCommissionBalance ?? 0);
      const maxNeg = Number(d.maxNegativeBalance ?? -10000);
      if (isCash && commBal < maxNeg) continue;

      if (hasOrigin && d.location?.latitude && d.location?.longitude) {
        const distKm = haversineKm(
          originLat,
          originLng,
          Number(d.location.latitude),
          Number(d.location.longitude)
        );
        if (distKm > 15) continue;
      }

      if (typeof d.expoPushToken === 'string' && d.expoPushToken) tokens.push(d.expoPushToken);
      if (typeof d.pushToken === 'string' && d.pushToken) tokens.push(d.pushToken);
    }

    const uniqueTokens = Array.from(new Set(tokens));
    if (uniqueTokens.length === 0) {
      return NextResponse.json({ success: true, targeted: 0, sent: 0 });
    }

    const originShort = String(trip.origin || 'Tu zona').split(',')[0].trim();
    const destShort = String(trip.destination || 'Destino').split(',')[0].trim();

    const pushRes = await sendExpoPushNotifications({
      tokens: uniqueTokens,
      title: '🚕 Nueva solicitud de viaje TravelCab',
      message: `Desde ${originShort} hasta ${destShort} (${trip.paymentMethod || 'Efectivo'})`,
      soundAlert: 'driver_alert',
      category: 'trip_request',
      data: {
        type: 'trip_request',
        category: 'trip_request',
        tripId,
      },
    });

    return NextResponse.json({
      success: true,
      targeted: uniqueTokens.length,
      ...pushRes,
    });
  } catch (error: any) {
    console.error('[trips/dispatch-push] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal error' }, { status: 500 });
  }
}
