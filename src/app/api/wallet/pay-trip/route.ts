import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import {
  getAdminDb,
  adminAwareGetDoc,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

// POST /api/wallet/pay-trip
// Débito automático en 1 clic usando Saldo Prepago de Billetera TravelCab del pasajero.
export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const tripId = String(body?.tripId || '').trim();
    if (!tripId) {
      return NextResponse.json({ error: 'tripId es requerido.' }, { status: 400 });
    }

    const tripSnap = await adminAwareGetDoc('trips', tripId, authRes.idToken);
    if (!tripSnap.exists || !tripSnap.data()) {
      return NextResponse.json({ error: 'Viaje no encontrado.' }, { status: 404 });
    }

    const trip = tripSnap.data();
    const uid = authRes.user.uid;
    const isPassenger = trip.passengerId === uid || trip.userId === uid;
    if (!isPassenger && !authRes.user.isAdmin) {
      return NextResponse.json({ error: 'No autorizado para abonar este viaje.' }, { status: 403 });
    }

    if (trip.paymentStatus === 'paid') {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        amountPaid: Number(trip.walletPaidAmount || trip.estimatedPrice || trip.price || 0),
      });
    }

    const baseAmount = Number(trip.estimatedPrice || trip.price || 0);
    const debtIncluded = Math.max(0, Number(trip.debtIncludedArs || 0));
    const amountDue = Math.round(baseAmount);

    if (amountDue <= 0) {
      return NextResponse.json({ error: 'Importe de viaje inválido.' }, { status: 400 });
    }

    const now = Date.now();
    const adminDb = getAdminDb();
    let newBalance = 0;

    if (adminDb) {
      const userRef = adminDb.collection('users').doc(uid);
      const tripRef = adminDb.collection('trips').doc(tripId);
      const txRef = userRef.collection('wallet_transactions').doc(`trip_${tripId}`);

      await adminDb.runTransaction(async (tx) => {
        const [uSnap, tSnap] = await Promise.all([tx.get(userRef), tx.get(tripRef)]);
        const uData = uSnap.exists ? uSnap.data() || {} : {};
        const tData = tSnap.exists ? tSnap.data() || {} : {};

        if (tData.paymentStatus === 'paid') {
          newBalance = Number(uData.walletBalance || 0);
          return;
        }

        const currentBal = Number(uData.walletBalance || 0);
        if (currentBal < amountDue) {
          throw new Error(`INSUFFICIENT_FUNDS:${currentBal}:${amountDue}`);
        }

        newBalance = Math.round(currentBal - amountDue);
        const currentDebt = Number(uData.pendingDebtArs || 0);
        const nextDebt = debtIncluded > 0 ? Math.max(0, currentDebt - debtIncluded) : currentDebt;

        tx.update(userRef, {
          walletBalance: newBalance,
          pendingDebtArs: nextDebt,
          updatedAt: now,
        });

        tx.set(txRef, {
          type: 'trip_debit',
          amount: -amountDue,
          balanceBefore: currentBal,
          balanceAfter: newBalance,
          tripId,
          debtCleared: debtIncluded,
          concept: `Viaje TravelCab ${String(tData.origin || '').split(',')[0]} → ${String(tData.destination || '').split(',')[0]}`.slice(0, 140),
          createdAt: now,
        });

        tx.update(tripRef, {
          paymentStatus: 'paid',
          walletPaidAmount: amountDue,
          paidAt: now,
          updatedAt: now,
        });
      });
    } else {
      const userSnap = await adminAwareGetDoc('users', uid, authRes.idToken);
      const uData = userSnap.exists ? userSnap.data() || {} : {};
      const currentBal = Number(uData.walletBalance || 0);
      if (currentBal < amountDue) {
        return NextResponse.json(
          {
            error: `Saldo insuficiente en Billetera TravelCab ($${currentBal.toLocaleString('es-AR')} disponibles, requiere $${amountDue.toLocaleString('es-AR')}).`,
            walletBalance: currentBal,
            required: amountDue,
          },
          { status: 409 }
        );
      }
      newBalance = Math.round(currentBal - amountDue);
      const nextDebt = debtIncluded > 0 ? Math.max(0, Number(uData.pendingDebtArs || 0) - debtIncluded) : Number(uData.pendingDebtArs || 0);

      await adminAwareUpdateDoc('users', uid, {
        walletBalance: newBalance,
        pendingDebtArs: nextDebt,
        updatedAt: now,
      });

      await adminAwareSetDoc(
        `users/${uid}/wallet_transactions`,
        `trip_${tripId}`,
        {
          type: 'trip_debit',
          amount: -amountDue,
          balanceBefore: currentBal,
          balanceAfter: newBalance,
          tripId,
          debtCleared: debtIncluded,
          concept: `Viaje TravelCab ${tripId.slice(0, 8)}`,
          createdAt: now,
        },
        true
      ).catch(() => {});

      await adminAwareUpdateDoc('trips', tripId, {
        paymentStatus: 'paid',
        walletPaidAmount: amountDue,
        paidAt: now,
        updatedAt: now,
      });
    }

    return NextResponse.json({
      success: true,
      tripId,
      amountPaid: amountDue,
      newBalance,
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.startsWith('INSUFFICIENT_FUNDS:')) {
      const [, bal, reqAmt] = msg.split(':');
      return NextResponse.json(
        {
          error: `Saldo insuficiente en Billetera TravelCab ($${Number(bal).toLocaleString('es-AR')} disponibles, requiere $${Number(reqAmt).toLocaleString('es-AR')}).`,
          walletBalance: Number(bal),
          required: Number(reqAmt),
        },
        { status: 409 }
      );
    }
    console.error('[Wallet Pay Trip Error]:', err);
    return NextResponse.json({ error: msg || 'Error debitando billetera.' }, { status: 500 });
  }
}
