import { NextRequest, NextResponse } from 'next/server';
import { adminAwareGetDoc, adminAwareGetDocs } from '@/lib/firebase-admin';
import {
  buildPublicReservationProjection,
  normalizeReservationDoc,
  PublicReservationProjection,
} from '@/lib/experience-reservations';

// GET /api/experiences/reservations/public-lookup?code=EXP-123456&t=TOKEN|&phoneLast4=1234|&source=checkout
// Permite al pasajero consultar el estado en vivo y su Voucher QR sin exponer PII a terceros.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawCode = (searchParams.get('code') || searchParams.get('file') || '').trim().toUpperCase();
    const token = (searchParams.get('t') || searchParams.get('token') || '').trim().toUpperCase();
    const phoneLast4 = (searchParams.get('phoneLast4') || '').replace(/\D/g, '').slice(-4);
    const source = (searchParams.get('source') || '').trim().toLowerCase();

    if (!rawCode || rawCode.length < 4) {
      return NextResponse.json(
        { success: false, error: 'Ingresá un código de reserva válido.' },
        { status: 400 }
      );
    }

    let projection: PublicReservationProjection | null = null;

    // 1. Buscar primero en la proyección pública sanitizada (experience_reservation_status)
    try {
      const projSnap = await adminAwareGetDoc('experience_reservation_status', rawCode);
      if (projSnap.exists && projSnap.data()) {
        projection = projSnap.data() as PublicReservationProjection;
      }
    } catch {
      // Continuar con fallback a experience_reservations
    }

    // 2. Fallback para reservas legacy (anteriores a esta actualización) vía Admin SDK / query
    if (!projection) {
      try {
        const directSnap = await adminAwareGetDoc('experience_reservations', rawCode);
        if (directSnap.exists && directSnap.data()) {
          const norm = normalizeReservationDoc(directSnap.id, directSnap.data());
          projection = buildPublicReservationProjection(norm);
        }
      } catch {
        // Ignorar si rules restringen en entorno sin Admin SDK
      }
    }

    if (!projection) {
      try {
        const byCode = await adminAwareGetDocs('experience_reservations', {
          where: [['reservationCode', '==', rawCode]],
          limit: 1,
        });
        if (!byCode.empty) {
          const d = byCode.docs[0];
          projection = buildPublicReservationProjection(normalizeReservationDoc(d.id, d.data()));
        }
      } catch {
        // Ignorar
      }
    }

    if (!projection) {
      return NextResponse.json(
        {
          success: false,
          notFound: true,
          error: `No encontramos una reserva con el código "${rawCode}". Verificá el código o consultanos por WhatsApp.`,
        },
        { status: 404 }
      );
    }

    const tokenMatches = Boolean(
      token && projection.trackingToken && token === projection.trackingToken.toUpperCase()
    );
    const phoneMatches = Boolean(
      phoneLast4.length === 4 && projection.phoneLast4 && phoneLast4 === projection.phoneLast4
    );

    // Acceso verificado completo (link directo con token o últimos 4 dígitos del WhatsApp)
    if (tokenMatches || phoneMatches) {
      const { trackingToken: _hiddenToken, phoneLast4: _hiddenPhone, emailHashPrefix: _hiddenEmail, ...safeData } =
        projection;
      return NextResponse.json({
        success: true,
        verified: true,
        reservation: {
          ...safeData,
          canPayBalance: safeData.balanceDue > 0 && safeData.estado !== 'Cancelada',
        },
      });
    }

    // En pantalla de retorno de checkout sin token (legacy), devolver solo resumen mínimo no sensible
    if (source === 'checkout') {
      return NextResponse.json({
        success: true,
        verified: false,
        reservation: {
          reservationCode: projection.reservationCode,
          businessUnit: projection.businessUnit,
          tourTitle: projection.tourTitle,
          destination: projection.destination,
          departureDate: projection.departureDate,
          paxCount: projection.paxCount,
          estado: projection.estado,
          operationalStatus: projection.operationalStatus,
          currency: projection.currency,
          totalPrice: projection.totalPrice,
          paidAmount: projection.paidAmount,
          balanceDue: projection.balanceDue,
          canPayBalance: projection.balanceDue > 0 && projection.estado !== 'Cancelada',
        },
      });
    }

    return NextResponse.json(
      {
        success: false,
        requiresVerification: true,
        reservationCode: projection.reservationCode,
        tourTitle: projection.tourTitle,
        error:
          phoneLast4.length > 0
            ? 'Los últimos 4 dígitos del teléfono no coinciden con la reserva.'
            : 'Por tu privacidad, ingresá los últimos 4 dígitos del WhatsApp con el que reservaste.',
      },
      { status: 403 }
    );
  } catch (error: any) {
    console.error('[API /experiences/reservations/public-lookup] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error consultando el estado de la reserva.' },
      { status: 500 }
    );
  }
}
