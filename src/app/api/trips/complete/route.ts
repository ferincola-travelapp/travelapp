// =============================================================================
// COMPLETE TRIP & SETTLE DRIVER COMMISSION SERVER-SIDE
// POST /api/trips/complete
// Finaliza el viaje de forma idempotente, valida pago digital y calcula
// comisiones/ganancias reales del conductor en el servidor.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireDriverOrAdmin } from '@/lib/api-auth';
import {
  getAdminDb,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import { issueAndSendTripReceipt } from '@/lib/receipt-mailer';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    // Modo Taxímetro Digital ("Viaje Libre"): crea el viaje y liquida comisión server-side
    if (body?.mode === 'taximeter') {
      const driverAuth = await requireDriverOrAdmin(req);
      if (driverAuth.error) return driverAuth.error;

      const driverId = driverAuth.user.uid;
      const finalPrice = Number(body?.finalPrice || 0);
      if (!finalPrice || Number.isNaN(finalPrice) || finalPrice <= 0) {
        return NextResponse.json({ error: 'Importe válido de taxímetro requerido.' }, { status: 400 });
      }

      const driverSnap = await adminAwareGetDoc('drivers', driverId, driverAuth.idToken).catch(() => null);
      const driverData = driverSnap?.exists ? driverSnap.data() || {} : {};
      const commissionPct = Number(driverData.commissionPct ?? 15);
      const commissionFee = Math.round(finalPrice * (commissionPct / 100));
      const driverNet = Math.max(0, finalPrice - commissionFee);
      const balanceDelta = -commissionFee;
      const now = Date.now();
      const tripId = `taxi_${now}_${driverId.slice(0, 6)}`;
      const txConcept = `Comisión Taxímetro ${commissionPct}% · Viaje ${tripId.slice(0, 8)}`;

      const tripPayload = {
        driverId,
        driverName: String(body?.driverName || driverData.name || 'Conductor'),
        origin: String(body?.origin || 'Viaje Libre (Taxímetro)'),
        destination: String(body?.destination || 'Destino finalizado por Taxímetro'),
        distanceKm: Number(body?.distanceKm || 0),
        durationMinutes: Number(body?.durationMinutes || 0),
        estimatedPrice: finalPrice,
        price: finalPrice,
        finalPrice,
        commissionPct,
        commissionFee,
        driverNetAmount: driverNet,
        paymentMethod: 'Efectivo',
        paymentStatus: 'paid',
        channel: 'taximeter',
        serviceType: 'taxi',
        status: 'completed',
        createdAt: now,
        completedAt: now,
        paidAt: now,
        updatedAt: now,
      };

      const adminDb = getAdminDb();
      if (adminDb) {
        await adminDb.runTransaction(async (tx) => {
          const tripRef = adminDb.collection('trips').doc(tripId);
          const driverRef = adminDb.collection('drivers').doc(driverId);
          const latestDriver = await tx.get(driverRef);
          const d = latestDriver.exists ? latestDriver.data() || {} : {};

          tx.set(tripRef, tripPayload);
          if (latestDriver.exists) {
            tx.update(driverRef, {
              totalTrips: Number(d.totalTrips || 0) + 1,
              currentCommissionBalance: Number(d.currentCommissionBalance || 0) + balanceDelta,
              monthlyEarnings: Number(d.monthlyEarnings || 0) + finalPrice,
              totalEarnings: Number(d.totalEarnings || 0) + finalPrice,
              currentTripId: null,
              updatedAt: now,
            });
          }
          tx.set(driverRef.collection('transactions').doc(`trip_${tripId}`), {
            type: 'commission_debit',
            amount: balanceDelta,
            grossFare: finalPrice,
            commissionFee,
            commissionPct,
            paymentMethod: 'Efectivo',
            concept: txConcept,
            tripId,
            createdAt: now,
          });
        });
      } else {
        await adminAwareSetDoc('trips', tripId, tripPayload, true, driverAuth.idToken);
        if (driverSnap?.exists) {
          await adminAwareUpdateDoc(
            'drivers',
            driverId,
            {
              totalTrips: Number(driverData.totalTrips || 0) + 1,
              currentCommissionBalance:
                Number(driverData.currentCommissionBalance || 0) + balanceDelta,
              monthlyEarnings: Number(driverData.monthlyEarnings || 0) + finalPrice,
              totalEarnings: Number(driverData.totalEarnings || 0) + finalPrice,
              currentTripId: null,
              updatedAt: now,
            },
            driverAuth.idToken
          );
          await adminAwareSetDoc(
            `drivers/${driverId}/transactions`,
            `trip_${tripId}`,
            {
              type: 'commission_debit',
              amount: balanceDelta,
              grossFare: finalPrice,
              commissionFee,
              commissionPct,
              paymentMethod: 'Efectivo',
              concept: txConcept,
              tripId,
              createdAt: now,
            },
            true,
            driverAuth.idToken
          ).catch(() => {});
        }
      }

      if (body?.passengerEmail) {
        issueAndSendTripReceipt({
          tripId,
          passengerEmail: String(body.passengerEmail),
          passengerName: String(body?.passengerName || 'Pasajero TravelCab'),
          amount: finalPrice,
          origin: tripPayload.origin,
          destination: tripPayload.destination,
          driverName: tripPayload.driverName,
          vehiclePlate: driverData.activeVehicle?.plate || driverData.vehicle?.licensePlate || '',
          paymentMethod: 'Efectivo',
          distanceKm: tripPayload.distanceKm,
          durationMinutes: tripPayload.durationMinutes,
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        tripId,
        finalPrice,
        commissionFee,
        commissionPct,
        driverNet,
        balanceDelta,
      });
    }

    const authRes = await requireAuth(req);
    if (authRes.error) return authRes.error;

    const tripId = String(body?.tripId || '').trim();
    if (!tripId) {
      return NextResponse.json({ error: 'tripId es requerido' }, { status: 400 });
    }

    const tripSnap = await adminAwareGetDoc('trips', tripId, authRes.idToken);
    if (!tripSnap.exists || !tripSnap.data()) {
      return NextResponse.json({ error: 'Viaje no encontrado' }, { status: 404 });
    }

    const trip = tripSnap.data();
    const isAssignedDriver = trip.driverId === authRes.user.uid;
    if (!isAssignedDriver && !authRes.user.isAdmin) {
      return NextResponse.json(
        { error: 'Solo el conductor asignado o un administrador puede finalizar este viaje.' },
        { status: 403 }
      );
    }

    if (trip.status === 'completed') {
      return NextResponse.json({
        success: true,
        alreadyCompleted: true,
        tripId,
        finalPrice: Number(trip.finalPrice || trip.estimatedPrice || trip.price || 0),
      });
    }

    const paymentMethodRaw = String(trip.paymentMethod || 'Efectivo');
    const paymentLower = paymentMethodRaw.toLowerCase();
    const isMercadoPago = paymentLower.includes('mercado');
    const isWallet =
      paymentLower.includes('billetera') ||
      paymentLower.includes('wallet') ||
      paymentLower.includes('prepago');
    const isDirectDriverCollection =
      !isMercadoPago && !isWallet &&
      (!trip.paymentMethod ||
        paymentLower === 'efectivo' ||
        paymentLower.includes('transfer'));

    if (isMercadoPago && trip.paymentStatus !== 'paid') {
      return NextResponse.json(
        {
          error:
            'El viaje con Mercado Pago todavía no figura acreditado. Verificá el pago antes de finalizar.',
        },
        { status: 409 }
      );
    }

    const driverId = String(trip.driverId || '');
    const driverSnap = driverId
      ? await adminAwareGetDoc('drivers', driverId, authRes.idToken).catch(() => null)
      : null;
    const driverData = driverSnap?.exists ? driverSnap.data() || {} : {};

    const bodyFinalPrice = Number(body?.finalPrice || 0);
    const serverExpectedFare = Number(trip.finalPrice || trip.estimatedPrice || trip.price || 0);
    const finalPrice = bodyFinalPrice > 0 ? Math.round(bodyFinalPrice) : Math.round(serverExpectedFare);

    // Prioridad de comisión: Tarifario por categoría/modalidad (salvo excepción explícita en chofer)
    let commissionPct = Number(
      trip.driverCommissionPct ?? driverData.commissionPct ?? 15
    );
    const customDriverOverride =
      driverData?.useCustomCommission === true && typeof driverData?.commissionPct === 'number';
    if (!customDriverOverride) {
      try {
        const category = String(trip.category || trip.serviceType || 'estandar');
        const rawType = String(trip.serviceCategory || trip.serviceType || '').toLowerCase();
        let normalizedType = 'mu';
        if (rawType.includes('arc') || rawType.includes('interurban') || rawType.includes('compartido')) {
          normalizedType = 'arc';
        } else if (rawType.includes('transfer') || rawType.includes('traslado') || rawType.includes('punto')) {
          normalizedType = 'transfers';
        }
        const allTypeSnap = await adminAwareGetDocs('tariffs', {
          where: [
            ['type', '==', normalizedType],
            ['isActive', '==', true],
          ],
          limit: 12,
        }).catch(() => null);
        const normCat = category.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        const matched = allTypeSnap?.docs.find((d) => {
          const c = String(d.data()?.category || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          return c === normCat;
        });
        const tData = matched?.data() || (!allTypeSnap?.empty ? allTypeSnap?.docs[0]?.data() : null);
        if (tData && typeof tData.commissionRate === 'number') {
          commissionPct = Number(tData.commissionRate);
        } else if (tData && typeof tData.commissionRatePct === 'number') {
          commissionPct = Number(tData.commissionRatePct);
        }
      } catch {
        // Mantener fallback
      }
    } else {
      commissionPct = Number(driverData.commissionPct);
    }

    const debtIncludedArs = Math.max(0, Number(trip.debtIncludedArs || 0));
    const farePortion = Math.max(0, finalPrice - debtIncludedArs);
    const commissionBaseFare = isMercadoPago
      ? Math.max(
          0,
          Number(trip.commissionBaseFare || trip.baseNetFare || 0) ||
            (Number(trip.digitalFeePct || 0) > 0
              ? Math.round(farePortion / (1 + Number(trip.digitalFeePct) / 100))
              : farePortion)
        )
      : farePortion;

    const commissionFee = Math.round(commissionBaseFare * (commissionPct / 100));
    const driverNet = Math.max(0, farePortion - commissionFee);
    const now = Date.now();
    const passengerUidForSettlement = String(trip.passengerId || trip.userId || '').trim();

    let balanceDelta = 0;
    let txConcept = '';
    let passengerDebtDelta = 0;
    let walletAdditionalDebit = 0;

    if (isDirectDriverCollection) {
      const hasExplicitCash =
        typeof body?.cashCollectedArs === 'number' && !Number.isNaN(body.cashCollectedArs) && body.cashCollectedArs >= 0;
      const cashCollected = hasExplicitCash ? Math.round(body.cashCollectedArs) : finalPrice;
      const unpaidDiff = cashCollected < finalPrice ? Math.round(finalPrice - cashCollected) : 0;

      passengerDebtDelta = unpaidDiff;
      balanceDelta = -commissionFee - debtIncludedArs + unpaidDiff;
      txConcept =
        unpaidDiff > 0
          ? `Comisión ${commissionPct}% + Compensación deuda pasajero (+$${unpaidDiff.toLocaleString('es-AR')}) · Viaje ${tripId.slice(0, 6)}`
          : paymentLower.includes('transfer')
          ? `Comisión Transferencia ${commissionPct}% · Viaje ${tripId.slice(0, 6)}`
          : `Comisión Efectivo ${commissionPct}% · Viaje ${tripId.slice(0, 6)}`;
    } else if (isWallet) {
      const prePaidWallet = Number(trip.walletPaidAmount || 0);
      if (finalPrice > prePaidWallet) {
        walletAdditionalDebit = Math.round(finalPrice - prePaidWallet);
      }
      balanceDelta = driverNet;
      txConcept = `Crédito Viaje Billetera TravelCab (${commissionPct}% desc.) · Viaje ${tripId.slice(0, 6)}`;
    } else if (isMercadoPago && trip.mpSplitApplied) {
      const debtRecovered = Math.max(0, Number(trip.mpDebtRecovered || 0));
      const dynamicExtra = finalPrice > serverExpectedFare ? Math.round(finalPrice - serverExpectedFare) : 0;
      const dynamicExtraNet = dynamicExtra > 0 ? Math.max(0, dynamicExtra - Math.round(dynamicExtra * (commissionPct / 100))) : 0;
      passengerDebtDelta = dynamicExtra;
      balanceDelta = debtRecovered + dynamicExtraNet;
      txConcept =
        debtRecovered > 0
          ? `MP Split + Recupero de Saldo Negativo ($${debtRecovered.toLocaleString('es-AR')}) · Viaje ${tripId.slice(0, 6)}`
          : dynamicExtra > 0
          ? `MP Split + Adicional dinámico ($${dynamicExtraNet.toLocaleString('es-AR')}) · Viaje ${tripId.slice(0, 6)}`
          : `Viaje MP Split liquidado al instante · Viaje ${tripId.slice(0, 6)}`;
    } else {
      const dynamicExtra = isMercadoPago && finalPrice > serverExpectedFare ? Math.round(finalPrice - serverExpectedFare) : 0;
      passengerDebtDelta = dynamicExtra;
      balanceDelta = driverNet;
      txConcept = `Crédito Viaje Digital (${commissionPct}% desc.) · Viaje ${tripId.slice(0, 6)}`;
    }

    const adminDb = getAdminDb();
    if (adminDb && driverId) {
      await adminDb.runTransaction(async (tx) => {
        const tripRef = adminDb.collection('trips').doc(tripId);
        const latestTrip = await tx.get(tripRef);
        if (!latestTrip.exists || latestTrip.data()?.status === 'completed') {
          return;
        }

        const driverRef = adminDb.collection('drivers').doc(driverId);
        const latestDriver = await tx.get(driverRef);
        const d = latestDriver.exists ? latestDriver.data() || {} : {};

        let latestPax: FirebaseFirestore.DocumentSnapshot | null = null;
        const paxRef = passengerUidForSettlement
          ? adminDb.collection('users').doc(passengerUidForSettlement)
          : null;
        if (paxRef && (walletAdditionalDebit > 0 || passengerDebtDelta > 0 || (isDirectDriverCollection && debtIncludedArs > 0))) {
          latestPax = await tx.get(paxRef);
        }

        let paidFromWalletExtra = 0;
        let debtFromShortfall = 0;
        if (paxRef && latestPax?.exists) {
          const pData = latestPax.data() || {};
          const curWallet = Number(pData.walletBalance || 0);
          let curDebt = Number(pData.pendingDebtArs || 0);

          if (isDirectDriverCollection && debtIncludedArs > 0 && passengerDebtDelta === 0) {
            curDebt = Math.max(0, curDebt - debtIncludedArs);
          }

          if (walletAdditionalDebit > 0) {
            paidFromWalletExtra = Math.min(curWallet, walletAdditionalDebit);
            debtFromShortfall = Math.max(0, walletAdditionalDebit - paidFromWalletExtra);
          }

          const nextWallet = Math.max(0, Math.round(curWallet - paidFromWalletExtra));
          const nextDebt = Math.max(0, Math.round(curDebt + passengerDebtDelta + debtFromShortfall));

          tx.update(paxRef, {
            walletBalance: nextWallet,
            pendingDebtArs: nextDebt,
            updatedAt: now,
          });

          if (paidFromWalletExtra > 0) {
            tx.set(paxRef.collection('wallet_transactions').doc(`trip_${tripId}_extra`), {
              type: 'trip_dynamic_debit',
              amount: -paidFromWalletExtra,
              balanceBefore: curWallet,
              balanceAfter: nextWallet,
              tripId,
              concept: `Ajuste dinámico viaje ${tripId.slice(0, 6)}`,
              createdAt: now,
            });
          }
          if (passengerDebtDelta + debtFromShortfall > 0) {
            const addedDebt = passengerDebtDelta + debtFromShortfall;
            tx.set(paxRef.collection('wallet_transactions').doc(`debt_${tripId}`), {
              type: 'trip_debt',
              amount: -addedDebt,
              debtAdded: addedDebt,
              tripId,
              concept: `Saldo pendiente por diferencia/espera en viaje ${tripId.slice(0, 6)}`,
              createdAt: now,
            });
          }
        }

        tx.update(tripRef, {
          status: 'completed',
          finalPrice,
          commissionFee,
          commissionPct,
          commissionBaseFare,
          driverNetAmount: driverNet,
          passengerDebtAdded: passengerDebtDelta + debtFromShortfall,
          ...(isWallet ? { paymentStatus: 'paid', paidAt: now, walletPaidAmount: Number(trip.walletPaidAmount || 0) + paidFromWalletExtra } : {}),
          completedAt: now,
          updatedAt: now,
          ...(isDirectDriverCollection ? { paymentStatus: 'paid', paidAt: now } : {}),
        });

        if (latestDriver.exists) {
          tx.update(driverRef, {
            totalTrips: Number(d.totalTrips || 0) + 1,
            currentCommissionBalance: Number(d.currentCommissionBalance || 0) + balanceDelta,
            monthlyEarnings: Number(d.monthlyEarnings || 0) + farePortion,
            totalEarnings: Number(d.totalEarnings || 0) + farePortion,
            currentTripId: null,
            updatedAt: now,
          });
        }

        const txRef = driverRef.collection('transactions').doc(`trip_${tripId}`);
        tx.set(txRef, {
          type: balanceDelta >= 0 ? 'credit' : 'commission_debit',
          amount: balanceDelta,
          grossFare: farePortion,
          commissionFee,
          commissionPct,
          paymentMethod: paymentMethodRaw,
          concept: txConcept,
          tripId,
          createdAt: now,
        });
      });
    } else {
      await adminAwareUpdateDoc(
        'trips',
        tripId,
        {
          status: 'completed',
          finalPrice,
          commissionFee,
          commissionPct,
          commissionBaseFare,
          driverNetAmount: driverNet,
          completedAt: now,
          updatedAt: now,
          ...(isDirectDriverCollection || isWallet ? { paymentStatus: 'paid', paidAt: now } : {}),
        }
      );

      if (driverId && driverSnap?.exists) {
        await adminAwareUpdateDoc(
          'drivers',
          driverId,
          {
            totalTrips: Number(driverData.totalTrips || 0) + 1,
            currentCommissionBalance:
              Number(driverData.currentCommissionBalance || 0) + balanceDelta,
            monthlyEarnings: Number(driverData.monthlyEarnings || 0) + farePortion,
            totalEarnings: Number(driverData.totalEarnings || 0) + farePortion,
            currentTripId: null,
            updatedAt: now,
          }
        );

        await adminAwareSetDoc(
          `drivers/${driverId}/transactions`,
          `trip_${tripId}`,
          {
            type: balanceDelta >= 0 ? 'credit' : 'commission_debit',
            amount: balanceDelta,
            grossFare: farePortion,
            commissionFee,
            commissionPct,
            paymentMethod: paymentMethodRaw,
            concept: txConcept,
            tripId,
            createdAt: now,
          },
          true
        ).catch(() => {});
      }
    }

    if (driverId) {
      await adminAwareUpdateDoc('drivers_public', driverId, {
        currentTripId: null,
        updatedAt: now,
      }).catch(() => {});
    }

    // Emisión y envío automático del comprobante de viaje por correo (idempotente, no bloquea el cierre)
    let autoEmail = String(trip.passengerEmail || '').trim();
    const passengerUid = String(trip.passengerId || trip.userId || '').trim();
    if (!autoEmail && passengerUid) {
      const paxSnap = await adminAwareGetDoc('users', passengerUid).catch(() => null);
      if (paxSnap?.exists) {
        autoEmail = String(paxSnap.data()?.email || '').trim();
      }
    }
    if (autoEmail) {
      issueAndSendTripReceipt({
        tripId,
        passengerEmail: autoEmail,
        passengerName: String(trip.passengerName || trip.userName || 'Pasajero TravelCab'),
        amount: finalPrice,
        origin: String(trip.origin || ''),
        destination: String(trip.destination || ''),
        driverName: String(trip.driverName || driverData?.name || 'Conductor Oficial TravelCab'),
        vehiclePlate: String(
          trip.vehiclePlate ||
            driverData?.activeVehicle?.plate ||
            driverData?.vehicle?.licensePlate ||
            ''
        ),
        paymentMethod: paymentMethodRaw,
        distanceKm: Number(trip.distanceKm || 0),
        durationMinutes: Number(trip.durationMinutes || 0),
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      tripId,
      finalPrice,
      commissionFee,
      commissionPct,
      driverNet,
      balanceDelta,
    });
  } catch (error: any) {
    console.error('[trips/complete] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal error' }, { status: 500 });
  }
}
