import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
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

// Función para verificar la firma de seguridad (x-signature) enviada por Mercado Pago
function verifyMercadoPagoSignature(req: NextRequest, dataId: string): boolean {
  const webhookSecret = process.env.MP_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return true;
  }

  const xSignature = req.headers.get('x-signature');
  const xRequestId = req.headers.get('x-request-id');

  if (!xSignature || !xRequestId) {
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

  if (!ts || !v1) return false;

  const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
  const hmac = crypto.createHmac('sha256', webhookSecret).update(manifest).digest('hex');

  return hmac === v1;
}

async function findExperienceReservation(externalRef: string): Promise<{ id: string; data: any } | null> {
  // 1. Intento directo por ID del documento (formato estándar EXP-XXXXXX / LV-XXXXXX)
  try {
    const direct = await adminAwareGetDoc('experience_reservations', externalRef);
    if (direct.exists && direct.data()) {
      return { id: direct.id, data: direct.data() };
    }
  } catch {
    // Continuar con búsquedas por campo
  }

  // 2. Búsquedas por reservationCode, fileNumber o externalPaymentId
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

export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const searchParams = url.searchParams;
    const body = await req.json().catch(() => ({}));

    const paymentId = body.data?.id || body.id || searchParams.get('data.id') || searchParams.get('id') || '';

    if (paymentId) {
      const isValidSignature = verifyMercadoPagoSignature(req, String(paymentId));
      if (!isValidSignature) {
        console.warn('[MP Webhook] Firma de seguridad inválida (x-signature check failed)');
        return NextResponse.json({ error: 'Firma de seguridad no válida' }, { status: 401 });
      }
    }

    const timestamp = Date.now();
    await adminAwareAddDoc('payment_webhooks_log', {
      provider: 'mercadopago',
      receivedAt: timestamp,
      queryParams: Object.fromEntries(searchParams.entries()),
      payload: body,
    }).catch(() => {});

    let externalRef =
      body.external_reference || body.data?.external_reference || searchParams.get('external_reference') || '';
    let status = String(body.status || body.data?.status || '').toLowerCase();
    let amount = Number(body.transaction_amount || body.data?.transaction_amount || 0);
    let paymentMethodDetail = String(body.payment_method_id || 'Mercado Pago');

    // Consultar estado real del pago en la API oficial de Mercado Pago usando paymentId.
    // IMPORTANTE: En Marketplace Split, el pago vive en la cuenta del vendedor (conductor),
    // por lo que intentamos primero con el token OAuth del collector (body.user_id) y luego con los tokens de la plataforma.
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
    if (paymentId && candidateTokens.length > 0) {
      for (const token of candidateTokens) {
        try {
          const mpRes = await fetch(
            `https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (mpRes.ok) {
            mpPaymentData = await mpRes.json();
            status = String(mpPaymentData.status || status).toLowerCase();
            externalRef = mpPaymentData.external_reference || externalRef;
            amount = Number(mpPaymentData.transaction_amount || amount);
            paymentMethodDetail = [mpPaymentData.payment_type_id, mpPaymentData.payment_method_id]
              .filter(Boolean)
              .join(' · ') || 'Mercado Pago';
            break;
          }
        } catch (mpFetchErr) {
          console.warn('[MP Webhook] No se pudo consultar /v1/payments:', mpFetchErr);
        }
      }
    }

    console.log(
      `[MP Webhook Real-time] PaymentID: ${paymentId}, Ref: ${externalRef}, Status: ${status}, Amount: $${amount}`
    );

    if (!externalRef) {
      return NextResponse.json({ status: 'ok', received: true, ignored: 'no_external_ref', timestamp });
    }

    // =========================================================================
    // A. CONCILIACIÓN DE PAGO APROBADO
    // =========================================================================
    if (status === 'approved') {
      // 1. Conciliar en viajes TravelCab (trips) — soporta external_reference "TCAB-<tripId>" o "<tripId>"
      try {
        const normalizedTripId = externalRef.startsWith('TCAB-')
          ? externalRef.slice('TCAB-'.length)
          : externalRef;

        let matchedTripId: string | null = null;
        let matchedTripData: any = null;

        const directTrip = await adminAwareGetDoc('trips', normalizedTripId).catch(() => null);
        if (directTrip?.exists && directTrip.data()) {
          matchedTripId = directTrip.id;
          matchedTripData = directTrip.data();
        } else {
          const tripDocs = await adminAwareGetDocs('trips', {
            where: [['externalReference', '==', externalRef]],
            limit: 1,
          });
          if (!tripDocs.empty) {
            matchedTripId = tripDocs.docs[0].id;
            matchedTripData = tripDocs.docs[0].data();
          }
        }

        if (matchedTripId) {
          const alreadyPaidTrip =
            matchedTripData?.paymentStatus === 'paid' &&
            String(matchedTripData?.mpPaymentId || '') === String(paymentId);

          await adminAwareUpdateDoc('trips', matchedTripId, {
            paymentStatus: 'paid',
            mpPaymentId: String(paymentId),
            paymentId: String(paymentId),
            mpPaymentMethodDetail: paymentMethodDetail,
            mpSplitConfirmed: Boolean(matchedTripData?.mpSplitApplied || mpPaymentData?.metadata?.split_applied),
            paidAt: timestamp,
          });

          if (!alreadyPaidTrip) {
            const feeAmount = Number(
              matchedTripData?.mpMarketplaceFee ||
                mpPaymentData?.fee_details?.find((f: any) => f.type === 'application_fee')?.amount ||
                0
            );
            await adminAwareAddDoc('cash_movements', {
              branchId: '3',
              branchName: 'TravelCab Movilidad',
              businessUnit: 'TravelCab',
              type: 'Ingreso',
              category: matchedTripData?.mpSplitApplied
                ? 'Comisión Viaje TravelCab (Mercado Pago Split)'
                : 'Cobro Viaje TravelCab (Mercado Pago)',
              description: `Viaje ${matchedTripId} · ${paymentMethodDetail}`,
              amount: matchedTripData?.mpSplitApplied && feeAmount > 0 ? feeAmount : amount,
              grossAmount: amount,
              currency: 'ARS',
              source: 'mercadopago_ipn',
              paymentId: String(paymentId),
              tripId: matchedTripId,
              driverId: matchedTripData?.driverId || null,
              registeredAt: new Date(timestamp).toISOString(),
              timestamp,
            }).catch(() => {});
          }
        }
      } catch {
        // Continuar con experiencias
      }

      // 2. Conciliar en reservas de experiencias / Luna Viajera / OTA (experience_reservations)
      const foundRes = await findExperienceReservation(externalRef);
      if (foundRes) {
        const normalized = normalizeReservationDoc(foundRes.id, foundRes.data);
        const mpIdStr = String(paymentId || '');

        // Idempotencia: evitar acreditar el mismo paymentId dos veces
        const alreadyRecorded =
          Boolean(mpIdStr) &&
          (normalized.financials.mpPaymentId === mpIdStr ||
            normalized.financials.paymentsHistory.some((p) => p.mpPaymentId === mpIdStr));

        if (!alreadyRecorded) {
          const paidNow = amount > 0 ? amount : normalized.financials.balanceDue || normalized.financials.totalPrice;
          const totalPrice = normalized.financials.totalPrice || paidNow;
          const newPaidAmount = Math.min(
            Math.max(totalPrice, normalized.financials.paidAmount + paidNow),
            normalized.financials.paidAmount + paidNow
          );
          const newBalanceDue = Math.max(0, totalPrice - newPaidAmount);
          const newEstado: 'Confirmada' | 'Señada' = newBalanceDue <= 0 ? 'Confirmada' : 'Señada';

          // Avanzar estado operativo solo si todavía estaba en pendiente_pago
          const nextOperationalStatus: OperationalStatus =
            normalized.operationalStatus === 'pendiente_pago'
              ? 'confirmada_sin_logistica'
              : normalized.operationalStatus;

          const nowIso = new Date().toISOString();
          const paymentEntry: PaymentHistoryEntry = {
            id: `mp_${mpIdStr || timestamp}`,
            date: nowIso,
            amount: paidNow,
            currency: normalized.financials.currency,
            method: `Mercado Pago (${paymentMethodDetail})`,
            concept:
              newBalanceDue <= 0
                ? 'Pago Total / Cancelación de Saldo (Mercado Pago)'
                : 'Seña / Pago Parcial (Mercado Pago)',
            reference: mpIdStr || externalRef,
            actor: 'Webhook Mercado Pago',
            mpPaymentId: mpIdStr || undefined,
          };

          const updatedPaymentsHistory = [...normalized.financials.paymentsHistory, paymentEntry];
          const updatedTimeline = [
            ...normalized.timeline,
            createTimelineEvent({
              type: 'payment_approved',
              title: `Pago Mercado Pago aprobado ($${paidNow.toLocaleString('es-AR')} ${normalized.financials.currency})`,
              detail:
                newBalanceDue <= 0
                  ? `Reserva saldada 100% · Op. #${mpIdStr || externalRef}`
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
            mpPaymentId: mpIdStr || normalized.financials.mpPaymentId || '',
            paymentGateway: 'MERCADOPAGO',
            paymentsHistory: updatedPaymentsHistory,
          };

          // Aviso automático por WhatsApp Cloud API (Híbrido) si está configurado y hay teléfono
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
            mpPaymentId: mpIdStr,
            paidAt: timestamp,
            paidAmount: newPaidAmount,
            expiresAt: newEstado === 'Confirmada' ? null : normalized.expiresAt || null,
            financials: updatedFinancials,
            timeline: updatedTimeline,
            updatedAt: nowIso,
          });

          // Actualizar proyección pública /mi-reserva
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

          // Registrar ingreso en caja
          await adminAwareAddDoc('cash_movements', {
            branchId: normalized.branchId || '3',
            branchName: normalized.branchName || 'Base Tucumán / NOA',
            type: 'Ingreso',
            category:
              normalized.businessUnit === 'lunaviajera'
                ? 'Venta Luna Viajera (Mercado Pago)'
                : 'Venta TravelApp Experience (Mercado Pago)',
            description: `Cobro MP Aprobado - ${normalized.reservationCode} (${normalized.tourTitle})`,
            amount: paidNow,
            currency: normalized.financials.currency,
            source: 'mercadopago_ipn',
            paymentId: mpIdStr,
            fileNumber: normalized.reservationCode,
            registeredAt: nowIso,
            timestamp,
          }).catch(() => {});

          // Sincronizar contracted_trips ("Mi Viaje")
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
      // =========================================================================
      // B. TRAZABILIDAD DE PAGOS PENDIENTES O RECHAZADOS (SIN PERDER LA RESERVA)
      // =========================================================================
      const foundRes = await findExperienceReservation(externalRef);
      if (foundRes) {
        const normalized = normalizeReservationDoc(foundRes.id, foundRes.data);
        const nowIso = new Date().toISOString();
        const isPending = status === 'pending' || status === 'in_process';
        const updatedTimeline = [
          ...normalized.timeline,
          createTimelineEvent({
            type: isPending ? 'payment_pending' : 'payment_rejected',
            title: isPending
              ? 'Pago en revisión / pendiente en Mercado Pago'
              : 'Intento de pago rechazado o cancelado en Mercado Pago',
            detail: `Op. #${paymentId || '-'} · Estado MP: ${status}`,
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
    provider: 'Mercado Pago Webhook Receptor Seguro (Conciliación & Trazabilidad Experience)',
    endpoint: '/api/webhooks/mercadopago',
  });
}
