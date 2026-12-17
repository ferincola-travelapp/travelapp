import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  getAdminDb,
  adminAwareAddDoc,
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import {
  buildPublicReservationProjection,
  buildTrackingUrl,
  buildWhatsAppTemplates,
  createTimelineEvent,
  normalizeReservationDoc,
  OperationalStatus,
  PaymentHistoryEntry,
} from '@/lib/experience-reservations';
import { sendWhatsAppTextMessage } from '@/lib/meta-whatsapp';
import {
  findDriverAccessTokenByMpUserId,
  getMpTokenForBusinessUnit,
} from '@/lib/mp-oauth';
import { issueAndSendTripReceipt } from '@/lib/receipt-mailer';

// Verificación estricta de firma HMAC x-signature con timingSafeEqual (fail-closed en producción)
function verifyMercadoPagoSignature(req: NextRequest, dataId: string): boolean {
  const webhookSecret = (process.env.MP_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[MP Webhook] MP_WEBHOOK_SECRET no configurado en producción.');
      return false;
    }
    return true;
  }

  const xSignature = req.headers.get('x-signature');
  const xRequestId = req.headers.get('x-request-id');

  if (!xSignature || !xRequestId || !dataId) {
    return false;
  }

  const parts = xSignature.split(',');
  let ts = '';
  let v1 = '';

  for (const part of parts) {
    const [key, value] = part.split('=');
    if (key?.trim() === 'ts') ts = (value || '').trim();
    if (key?.trim() === 'v1') v1 = (value || '').trim();
  }

  if (!ts || !v1 || !/^[a-f0-9]+$/i.test(v1)) return false;

  const manifest = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`;
  const hmac = crypto.createHmac('sha256', webhookSecret).update(manifest).digest('hex');

  const hmacBuf = Buffer.from(hmac, 'hex');
  const v1Buf = Buffer.from(v1.toLowerCase(), 'hex');
  if (hmacBuf.length !== v1Buf.length) return false;
  return crypto.timingSafeEqual(hmacBuf, v1Buf);
}

async function findExperienceReservation(externalRef: string): Promise<{ id: string; data: any } | null> {
  try {
    const direct = await adminAwareGetDoc('experience_reservations', externalRef);
    if (direct.exists && direct.data()) {
      return { id: direct.id, data: direct.data() };
    }
  } catch {
    // Continuar
  }

  for (const field of ['reservationCode', 'fileNumber', 'externalPaymentId']) {
    try {
      const snap = await adminAwareGetDocs('experience_reservations', {
        where: [[field, '==', externalRef]],
        limit: 1,
      });
      if (!snap.empty) {
        return { id: snap.docs[0].id, data: snap.docs[0].data() };
      }
    } catch {
      // Continuar
    }
  }

  return null;
}

async function findTravelCabTrip(externalRef: string): Promise<{ id: string; data: any } | null> {
  const normalizedTripId = externalRef.startsWith('TCAB-')
    ? externalRef.slice('TCAB-'.length)
    : externalRef;

  const directTrip = await adminAwareGetDoc('trips', normalizedTripId).catch(() => null);
  if (directTrip?.exists && directTrip.data()) {
    return { id: directTrip.id, data: directTrip.data() };
  }

  const tripDocs = await adminAwareGetDocs('trips', {
    where: [['externalReference', '==', externalRef]],
    limit: 1,
  }).catch(() => null);
  if (tripDocs && !tripDocs.empty) {
    return { id: tripDocs.docs[0].id, data: tripDocs.docs[0].data() };
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const searchParams = url.searchParams;
    const body = await req.json().catch(() => ({}));
    const timestamp = Date.now();

    const paymentId = String(
      body.data?.id || body.id || searchParams.get('data.id') || searchParams.get('id') || ''
    ).trim();

    if (!paymentId) {
      return NextResponse.json({ status: 'ignored', reason: 'missing_payment_id', timestamp });
    }

    const isValidSignature = verifyMercadoPagoSignature(req, paymentId);
    if (!isValidSignature) {
      console.warn('[MP Webhook] Firma de seguridad inválida (x-signature check failed)');
      await adminAwareAddDoc('payment_webhooks_log', {
        provider: 'mercadopago',
        type: 'signature_invalid',
        paymentId,
        hasSignatureHeader: Boolean(req.headers.get('x-signature')),
        hasRequestIdHeader: Boolean(req.headers.get('x-request-id')),
        receivedAt: timestamp,
      }).catch(() => {});
      return NextResponse.json({ error: 'Firma de seguridad no válida' }, { status: 401 });
    }

    if (body?.live_mode === false && paymentId === '123456') {
      return NextResponse.json(
        { status: 'ok', received: true, simulated: true, paymentId, timestamp },
        { status: 200 }
      );
    }

    await adminAwareAddDoc('payment_webhooks_log', {
      provider: 'mercadopago',
      paymentId,
      receivedAt: timestamp,
      queryParams: Object.fromEntries(searchParams.entries()),
      payload: body,
    }).catch(() => {});

    // Consultar estado real del pago en la API oficial de Mercado Pago (obligatorio)
    const candidateTokens: string[] = [];
    const webhookCollectorUserId = body.user_id || searchParams.get('user_id');
    if (webhookCollectorUserId) {
      const driverToken = await findDriverAccessTokenByMpUserId(String(webhookCollectorUserId));
      if (driverToken) candidateTokens.push(driverToken);
    }
    for (const unit of ['travelcab', 'travelmarket', 'experience', 'lunaviajera']) {
      const t = getMpTokenForBusinessUnit(unit);
      if (t && !t.includes('TU_ACCESS_TOKEN') && !candidateTokens.includes(t)) {
        candidateTokens.push(t);
      }
    }

    let mpPaymentData: any = null;
    for (const token of candidateTokens) {
      try {
        const mpRes = await fetch(
          `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (mpRes.ok) {
          mpPaymentData = await mpRes.json();
          break;
        }
      } catch (mpFetchErr) {
        console.warn('[MP Webhook] No se pudo consultar /v1/payments:', mpFetchErr);
      }
    }

    if (!mpPaymentData) {
      console.warn('[MP Webhook] Pago no verificable en API de Mercado Pago:', paymentId);
      return NextResponse.json(
        { status: 'ignored', reason: 'payment_not_verified_in_mp', paymentId, timestamp },
        { status: 200 }
      );
    }

    const status = String(mpPaymentData.status || '').toLowerCase();
    const externalRef = String(mpPaymentData.external_reference || '').trim();
    const amount = Number(mpPaymentData.transaction_amount || 0);
    const paymentMethodDetail =
      [mpPaymentData.payment_type_id, mpPaymentData.payment_method_id]
        .filter(Boolean)
        .join(' · ') || 'Mercado Pago';

    if (!externalRef) {
      return NextResponse.json({ status: 'ok', received: true, ignored: 'no_external_ref', timestamp });
    }

    // =========================================================================
    // A. CONCILIACIÓN DE PAGO APROBADO
    // =========================================================================
    if (status === 'approved') {
      // 1. Conciliar en viajes TravelCab (trips)
      try {
        const matchedTrip = await findTravelCabTrip(externalRef);
        if (matchedTrip) {
          const matchedTripId = matchedTrip.id;
          const matchedTripData = matchedTrip.data;
          const expectedFare = Number(
            matchedTripData?.finalPrice ||
              matchedTripData?.estimatedPrice ||
              matchedTripData?.price ||
              0
          );

          if (expectedFare > 0 && amount < expectedFare * 0.99) {
            await adminAwareAddDoc('payment_webhooks_log', {
              provider: 'mercadopago',
              type: 'amount_mismatch_rejected',
              tripId: matchedTripId,
              paymentId,
              expectedFare,
              paidAmount: amount,
              timestamp,
            }).catch(() => {});
            return NextResponse.json(
              { status: 'rejected', reason: 'amount_mismatch', timestamp },
              { status: 200 }
            );
          }

          // Idempotencia por paymentId
          const usedSnap = await adminAwareGetDoc('used_mp_payments', paymentId).catch(() => null);
          if (usedSnap?.exists && usedSnap.data()?.tripId && usedSnap.data()?.tripId !== matchedTripId) {
            return NextResponse.json(
              { status: 'rejected', reason: 'payment_id_reused', timestamp },
              { status: 200 }
            );
          }

          await adminAwareSetDoc(
            'used_mp_payments',
            paymentId,
            {
              paymentId,
              kind: 'travelcab_trip',
              tripId: matchedTripId,
              amount,
              recordedAt: timestamp,
            },
            true
          ).catch(() => {});

          const alreadyPaidTrip =
            matchedTripData?.paymentStatus === 'paid' &&
            String(matchedTripData?.mpPaymentId || '') === paymentId;

          await adminAwareUpdateDoc('trips', matchedTripId, {
            ...(matchedTripData?.channel === 'window_qr'
              ? {
                  status: 'completed',
                  completedAt: matchedTripData?.completedAt || timestamp,
                }
              : {}),
            paymentStatus: 'paid',
            mpPaymentId: paymentId,
            paymentId,
            mpPaymentMethodDetail: paymentMethodDetail,
            mpSplitConfirmed: Boolean(
              matchedTripData?.mpSplitApplied || mpPaymentData?.metadata?.split_applied
            ),
            paidAt: matchedTripData?.paidAt || timestamp,
          });

          if (
            !alreadyPaidTrip &&
            matchedTripData?.channel === 'window_qr' &&
            String(matchedTripData?.passengerEmail || '').includes('@')
          ) {
            issueAndSendTripReceipt({
              tripId: matchedTripId,
              passengerEmail: String(matchedTripData.passengerEmail),
              passengerName: String(matchedTripData.passengerName || 'Pasajero TravelCab'),
              amount: Number(amount || expectedFare || 0),
              origin: String(matchedTripData.origin || 'Pago QR en Unidad TravelCab'),
              destination: String(matchedTripData.destination || 'Cobro Directo Ventanilla'),
              driverName: String(matchedTripData.driverName || 'Conductor Oficial TravelCab'),
              vehiclePlate: String(matchedTripData.vehiclePlate || ''),
              paymentMethod: `Mercado Pago (${paymentMethodDetail})`,
            }).catch((mailErr) => {
              console.warn('[MP Webhook] No se pudo emitir comprobante QR:', mailErr);
            });
          }

          if (!alreadyPaidTrip) {
            const feeAmount = Number(
              matchedTripData?.mpMarketplaceFee ||
                mpPaymentData?.fee_details?.find((f: any) => f.type === 'application_fee')?.amount ||
                0
            );
            const nowIso = new Date(timestamp).toISOString();
            await adminAwareSetDoc(
              'cash_movements',
              `mp_trip_${paymentId}`,
              {
                branchId: '3',
                branchName: 'TravelCab Movilidad',
                businessUnit: 'TravelCab',
                autoSourceKey: 'travelcab',
                type: 'ingreso',
                concept: matchedTripData?.mpSplitApplied
                  ? `Comisión Split Viaje ${matchedTripId}`
                  : `Cobro Viaje TravelCab ${matchedTripId}`,
                category: matchedTripData?.mpSplitApplied
                  ? 'Comisión Viaje TravelCab (Mercado Pago Split)'
                  : 'Cobro Viaje TravelCab (Mercado Pago)',
                description: `Viaje ${matchedTripId} · ${paymentMethodDetail}`,
                amount: matchedTripData?.mpSplitApplied && feeAmount > 0 ? feeAmount : amount,
                grossAmount: amount,
                currency: 'ARS',
                source: 'mercadopago_ipn',
                paymentId,
                tripId: matchedTripId,
                driverId: matchedTripData?.driverId || null,
                date: nowIso,
                registeredAt: nowIso,
                timestamp,
              },
              true
            ).catch(() => {});
          }
        }
      } catch (tripErr) {
        console.warn('[MP Webhook] Error conciliando trip TravelCab:', tripErr);
      }

      // 3. Conciliar compras de Packs Prepagos de Billetera TravelCab (WPACK-...)
      if (externalRef.startsWith('WPACK-')) {
        try {
          const topupId = externalRef.slice('WPACK-'.length).trim();
          const topupSnap = await adminAwareGetDoc('wallet_topups', topupId).catch(() => null);
          if (topupSnap?.exists && topupSnap.data()) {
            const topupData = topupSnap.data();
            const expectedPrice = Number(topupData.priceArs || 0);
            if (topupData.status !== 'credited' && (expectedPrice <= 0 || amount >= expectedPrice * 0.99)) {
              const creditArs = Math.round(Number(topupData.creditArs || expectedPrice));
              const targetUid = String(topupData.userId || '').trim();
              if (targetUid && creditArs > 0) {
                const adminDb = getAdminDb();
                if (adminDb) {
                  await adminDb.runTransaction(async (tx) => {
                    const tRef = adminDb.collection('wallet_topups').doc(topupId);
                    const uRef = adminDb.collection('users').doc(targetUid);
                    const [latestTopup, latestUser] = await Promise.all([tx.get(tRef), tx.get(uRef)]);
                    if (latestTopup.data()?.status === 'credited') return;
                    const curBal = Number(latestUser.data()?.walletBalance || 0);
                    const nextBal = Math.round(curBal + creditArs);
                    tx.set(
                      uRef,
                      { walletBalance: nextBal, updatedAt: timestamp },
                      { merge: true }
                    );
                    tx.update(tRef, {
                      status: 'credited',
                      mpPaymentId: paymentId,
                      creditedAt: timestamp,
                    });
                    tx.set(uRef.collection('wallet_transactions').doc(`topup_${topupId}`), {
                      type: 'mp_pack_topup',
                      amount: creditArs,
                      paidArs: expectedPrice || amount,
                      bonusPct: Number(topupData.bonusPct || 0),
                      balanceBefore: curBal,
                      balanceAfter: nextBal,
                      mpPaymentId: paymentId,
                      concept: `Carga ${topupData.packName || 'Pack TravelCab'} (+${Number(topupData.bonusPct || 0)}% bono)`,
                      createdAt: timestamp,
                    });
                  });
                } else {
                  const uSnap = await adminAwareGetDoc('users', targetUid).catch(() => null);
                  const curBal = Number(uSnap?.data()?.walletBalance || 0);
                  const nextBal = Math.round(curBal + creditArs);
                  await adminAwareSetDoc('users', targetUid, { walletBalance: nextBal, updatedAt: timestamp }, true);
                  await adminAwareUpdateDoc('wallet_topups', topupId, {
                    status: 'credited',
                    mpPaymentId: paymentId,
                    creditedAt: timestamp,
                  });
                  await adminAwareSetDoc(
                    `users/${targetUid}/wallet_transactions`,
                    `topup_${topupId}`,
                    {
                      type: 'mp_pack_topup',
                      amount: creditArs,
                      paidArs: expectedPrice || amount,
                      bonusPct: Number(topupData.bonusPct || 0),
                      balanceBefore: curBal,
                      balanceAfter: nextBal,
                      mpPaymentId: paymentId,
                      concept: `Carga ${topupData.packName || 'Pack TravelCab'}`,
                      createdAt: timestamp,
                    },
                    true
                  ).catch(() => {});
                }

                const nowIso = new Date(timestamp).toISOString();
                await adminAwareSetDoc(
                  'cash_movements',
                  `mp_wpack_${paymentId}`,
                  {
                    branchId: '3',
                    branchName: 'TravelCab Movilidad',
                    businessUnit: 'TravelCab',
                    autoSourceKey: 'travelcab',
                    type: 'ingreso',
                    concept: `Venta ${topupData.packName || 'Pack Prepago'} (${topupId})`,
                    category: 'Venta Pack Prepago TravelCab (Mercado Pago)',
                    description: `Acreditó $${creditArs.toLocaleString('es-AR')} ARS en billetera de ${topupData.userEmail || targetUid}`,
                    amount: amount || expectedPrice,
                    currency: 'ARS',
                    source: 'mercadopago_ipn',
                    paymentId,
                    userId: targetUid,
                    date: nowIso,
                    registeredAt: nowIso,
                    timestamp,
                  },
                  true
                ).catch(() => {});
              }
            }
          }
        } catch (wErr) {
          console.warn('[MP Webhook] Error conciliando WPACK:', wErr);
        }
      }

      // 2. Conciliar en viajes TravelCab (trips) -> Wait: keeping section order clean!
      // Conciliar en reservas de experiencias / Luna Viajera / OTA (experience_reservations)
      const foundRes = await findExperienceReservation(externalRef);
      if (foundRes) {
        const normalized = normalizeReservationDoc(foundRes.id, foundRes.data);
        const alreadyRecorded =
          normalized.financials.mpPaymentId === paymentId ||
          normalized.financials.paymentsHistory.some((p) => p.mpPaymentId === paymentId);

        if (!alreadyRecorded) {
          const paidNow =
            amount > 0 ? amount : normalized.financials.balanceDue || normalized.financials.totalPrice;
          const totalPrice = normalized.financials.totalPrice || paidNow;
          const newPaidAmount = normalized.financials.paidAmount + paidNow;
          const newBalanceDue = Math.max(0, totalPrice - newPaidAmount);
          const newEstado: 'Confirmada' | 'Señada' = newBalanceDue <= 0 ? 'Confirmada' : 'Señada';

          const nextOperationalStatus: OperationalStatus =
            normalized.operationalStatus === 'pendiente_pago'
              ? 'confirmada_sin_logistica'
              : normalized.operationalStatus;

          const nowIso = new Date().toISOString();
          const paymentEntry: PaymentHistoryEntry = {
            id: `mp_${paymentId}`,
            date: nowIso,
            amount: paidNow,
            currency: normalized.financials.currency,
            method: `Mercado Pago (${paymentMethodDetail})`,
            concept:
              newBalanceDue <= 0
                ? 'Pago Total / Cancelación de Saldo (Mercado Pago)'
                : 'Seña / Pago Parcial (Mercado Pago)',
            reference: paymentId,
            actor: 'Webhook Mercado Pago',
            mpPaymentId: paymentId,
          };

          const updatedPaymentsHistory = [...normalized.financials.paymentsHistory, paymentEntry];
          const updatedTimeline = [
            ...normalized.timeline,
            createTimelineEvent({
              type: 'payment_approved',
              title: `Pago Mercado Pago aprobado ($${paidNow.toLocaleString('es-AR')} ${normalized.financials.currency})`,
              detail:
                newBalanceDue <= 0
                  ? `Reserva saldada 100% · Op. #${paymentId}`
                  : `Seña acreditada · Saldo pendiente: $${newBalanceDue.toLocaleString('es-AR')} ${normalized.financials.currency}`,
              actor: 'Mercado Pago (Automático)',
              channel: 'mercadopago_webhook',
              publicVisible: true,
              timestamp: nowIso,
            }),
          ];

          const updatedFinancials = {
            ...normalized.financials,
            totalPrice,
            paidAmount: newPaidAmount,
            balanceDue: newBalanceDue,
            pendingAmount: newBalanceDue,
            mpPaymentId: paymentId,
            paymentGateway: 'MERCADOPAGO',
            paymentsHistory: updatedPaymentsHistory,
          };

          if (normalized.telefonoPasajero) {
            const appBaseOrigin =
              process.env.NEXT_PUBLIC_APP_URL ||
              (normalized.businessUnit === 'lunaviajera'
                ? 'https://lunaviajera.travelapp.ar'
                : 'https://experience.travelapp.ar');

            const updatedPreviewRes = {
              ...normalized,
              estado: newEstado,
              operationalStatus: nextOperationalStatus,
              financials: updatedFinancials,
            };
            const templates = buildWhatsAppTemplates(updatedPreviewRes, appBaseOrigin);
            const cleanDigits = normalized.telefonoPasajero.replace(/\D/g, '');
            const waDigits =
              cleanDigits.length === 10
                ? `549${cleanDigits}`
                : cleanDigits.startsWith('0')
                ? `549${cleanDigits.slice(1)}`
                : cleanDigits;

            const waRes = await sendWhatsAppTextMessage(waDigits, templates.passengerConfirmation, {
              previewUrl: true,
            }).catch(() => ({ success: false, error: 'exception' }));

            if (waRes.success) {
              updatedTimeline.push(
                createTimelineEvent({
                  type: 'whatsapp_sent',
                  title: 'Confirmación y link /mi-reserva enviados automáticamente por WhatsApp',
                  detail: `Enviado a ${normalized.telefonoPasajero} vía Meta WhatsApp Cloud API`,
                  actor: 'Sistema Automático',
                  channel: 'whatsapp_api',
                  publicVisible: false,
                  timestamp: new Date().toISOString(),
                })
              );
            }
          }

          await adminAwareUpdateDoc('experience_reservations', foundRes.id, {
            estado: newEstado,
            status: newEstado === 'Confirmada' ? 'CONFIRMED' : 'DEPOSIT_PAID',
            operationalStatus: nextOperationalStatus,
            paymentStatus: `Aprobado (${paymentMethodDetail})`,
            mpPaymentId: paymentId,
            paidAt: timestamp,
            paidAmount: newPaidAmount,
            expiresAt: newEstado === 'Confirmada' ? null : normalized.expiresAt || null,
            financials: updatedFinancials,
            timeline: updatedTimeline,
            updatedAt: nowIso,
          });

          const finalNormalized = {
            ...normalized,
            estado: newEstado,
            operationalStatus: nextOperationalStatus,
            financials: updatedFinancials,
            timeline: updatedTimeline,
            expiresAt: newEstado === 'Confirmada' ? null : normalized.expiresAt || null,
          };
          await adminAwareSetDoc(
            'experience_reservation_status',
            normalized.reservationCode,
            buildPublicReservationProjection(finalNormalized),
            true
          ).catch(() => {});

          await adminAwareSetDoc(
            'cash_movements',
            `mp_res_${paymentId}`,
            {
              branchId: normalized.branchId || '3',
              branchName: normalized.branchName || 'Base Tucumán / NOA',
              businessUnit:
                normalized.businessUnit === 'lunaviajera'
                  ? 'Luna Viajera'
                  : 'TravelApp Experience',
              autoSourceKey:
                normalized.businessUnit === 'lunaviajera'
                  ? 'lunaviajera'
                  : 'experience',
              type: 'ingreso',
              concept: `Cobro MP ${normalized.reservationCode}`,
              category:
                normalized.businessUnit === 'lunaviajera'
                  ? 'Venta Luna Viajera (Mercado Pago)'
                  : 'Venta TravelApp Experience (Mercado Pago)',
              description: `Cobro MP Aprobado - ${normalized.reservationCode} (${normalized.tourTitle})`,
              amount: paidNow,
              currency: normalized.financials.currency,
              source: 'mercadopago_ipn',
              paymentId,
              fileNumber: normalized.reservationCode,
              date: nowIso,
              registeredAt: nowIso,
              timestamp,
            },
            true
          ).catch(() => {});

          const ctDirectId = `trip_${normalized.reservationCode}`;
          const ctUpdate = {
            status: newEstado === 'Confirmada' ? 'confirmed' : 'deposit_paid',
            paymentStatus: newEstado === 'Confirmada' ? 'paid' : 'partial',
            'payment.paidAmount': newPaidAmount,
            'payment.balanceDue': newBalanceDue,
            paidAt: timestamp,
            trackingUrl: buildTrackingUrl(
              process.env.NEXT_PUBLIC_APP_URL || 'https://experience.travelapp.ar',
              normalized.reservationCode,
              normalized.trackingToken
            ),
          };
          await adminAwareUpdateDoc('contracted_trips', ctDirectId, ctUpdate).catch(async () => {
            const ctSnap = await adminAwareGetDocs('contracted_trips', {
              where: [['reservationCode', '==', normalized.reservationCode]],
              limit: 1,
            }).catch(() => null);
            if (ctSnap && !ctSnap.empty) {
              await adminAwareUpdateDoc('contracted_trips', ctSnap.docs[0].id, ctUpdate).catch(() => {});
            }
          });
        }
      }
    } else if (status === 'pending' || status === 'in_process' || status === 'rejected' || status === 'cancelled') {
      const isPending = status === 'pending' || status === 'in_process';

      // Trazabilidad para viajes TravelCab
      const matchedTrip = await findTravelCabTrip(externalRef).catch(() => null);
      if (matchedTrip && matchedTrip.data?.paymentStatus !== 'paid') {
        await adminAwareUpdateDoc('trips', matchedTrip.id, {
          paymentStatus: isPending ? 'pending_payment' : 'payment_failed',
          mpLastPaymentStatus: status,
          mpPaymentId: paymentId,
          updatedAt: timestamp,
        }).catch(() => {});
      }

      const foundRes = await findExperienceReservation(externalRef);
      if (foundRes) {
        const normalized = normalizeReservationDoc(foundRes.id, foundRes.data);
        const nowIso = new Date().toISOString();
        const updatedTimeline = [
          ...normalized.timeline,
          createTimelineEvent({
            type: isPending ? 'payment_pending' : 'payment_rejected',
            title: isPending
              ? 'Pago en revisión / pendiente en Mercado Pago'
              : 'Intento de pago rechazado o cancelado en Mercado Pago',
            detail: `Op. #${paymentId} · Estado MP: ${status}`,
            actor: 'Mercado Pago (Automático)',
            channel: 'mercadopago_webhook',
            publicVisible: true,
            timestamp: nowIso,
          }),
        ];
        await adminAwareUpdateDoc('experience_reservations', foundRes.id, {
          paymentStatus: isPending ? 'Pendiente (Mercado Pago)' : 'Rechazado (Mercado Pago)',
          timeline: updatedTimeline,
          updatedAt: nowIso,
        }).catch(() => {});

        await adminAwareSetDoc(
          'experience_reservation_status',
          normalized.reservationCode,
          buildPublicReservationProjection({ ...normalized, timeline: updatedTimeline }),
          true
        ).catch(() => {});
      }
    }

    return NextResponse.json({ status: 'ok', received: true, timestamp });
  } catch (error) {
    console.error('[MP Webhook Error]:', error);
    return NextResponse.json({ error: 'Webhook Handler Failed' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'online',
    provider: 'Mercado Pago Webhook Receptor Seguro (Conciliación & Trazabilidad)',
    endpoint: '/api/webhooks/mercadopago',
  });
}
