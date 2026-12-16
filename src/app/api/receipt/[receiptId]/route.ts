import { NextRequest, NextResponse } from 'next/server';
import { adminAwareGetDoc } from '@/lib/firebase-admin';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ receiptId: string }> }
) {
  try {
    const { receiptId } = await context.params;
    const cleanId = String(receiptId || '').trim();
    if (!cleanId) {
      return NextResponse.json({ error: 'ID de comprobante requerido.' }, { status: 400 });
    }

    const snap = await adminAwareGetDoc('receipts', cleanId);
    if (!snap.exists || !snap.data()) {
      return NextResponse.json({ error: 'Comprobante no encontrado.' }, { status: 404 });
    }

    const r = snap.data() || {};
    return NextResponse.json({
      success: true,
      receipt: {
        id: cleanId,
        receiptNumber: r.receiptNumber || cleanId,
        tripId: r.tripId || '',
        formattedDate: r.formattedDate || '',
        passengerName: r.passengerName || 'Pasajero TravelCab',
        origin: r.origin || 'Origen no especificado',
        destination: r.destination || 'Destino no especificado',
        driverName: r.driverName || 'Conductor Oficial TravelCab',
        vehiclePlate: r.vehiclePlate || '',
        paymentMethod: r.paymentMethod || 'Efectivo',
        distanceKm: Number(r.distanceKm || 0),
        durationMinutes: Number(r.durationMinutes || 0),
        amount: Number(r.amount || 0),
        currency: r.currency || 'ARS',
        status: r.status || 'Emitido',
      },
    });
  } catch (err: any) {
    console.error('[Receipt Lookup Error]:', err);
    return NextResponse.json(
      { error: 'Error interno al consultar comprobante.' },
      { status: 500 }
    );
  }
}
