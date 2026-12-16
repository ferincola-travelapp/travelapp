import { NextRequest, NextResponse } from 'next/server';
import { issueAndSendTripReceipt } from '@/lib/receipt-mailer';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      tripId,
      passengerEmail,
      passengerName,
      amount,
      origin,
      destination,
      driverName,
      vehiclePlate,
      paymentMethod,
      distanceKm,
      durationMinutes,
      date,
    } = body || {};

    if (!passengerEmail) {
      return NextResponse.json({ error: 'Falta email del pasajero' }, { status: 400 });
    }

    const result = await issueAndSendTripReceipt({
      tripId,
      passengerEmail,
      passengerName,
      amount: Number(amount) || 0,
      origin,
      destination,
      driverName,
      vehiclePlate,
      paymentMethod,
      distanceKm: Number(distanceKm) || 0,
      durationMinutes: Number(durationMinutes) || 0,
      date,
    });

    return NextResponse.json({
      success: true,
      message: result.emailSent
        ? `Comprobante ${result.receipt.receiptNumber} emitido y enviado a ${result.receipt.passengerEmail}`
        : `Comprobante ${result.receipt.receiptNumber} emitido (${result.emailDeliveryStatus})`,
      receipt: result.receipt,
      receiptUrl: result.receiptUrl,
      emailSent: result.emailSent,
      alreadySent: result.alreadySent,
      emailDeliveryStatus: result.emailDeliveryStatus,
    });
  } catch (error: any) {
    console.error('[RECEIPT API ERROR]', error);
    return NextResponse.json(
      { error: error?.message || 'Error procesando recibo digital' },
      { status: 500 }
    );
  }
}
