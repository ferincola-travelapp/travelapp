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
    if (snap.exists && snap.data()) {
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
    }

    if (cleanId.startsWith('trip_')) {
      const tripId = cleanId.slice('trip_'.length).trim();
      if (tripId) {
        const tripSnap = await adminAwareGetDoc('trips', tripId).catch(() => null);
        if (tripSnap?.exists && tripSnap.data()) {
          const t = tripSnap.data() || {};
          if (t.status === 'completed' || t.paymentStatus === 'paid') {
            const rawTs = t.completedAt || t.paidAt || t.createdAt;
            const dateMs =
              typeof rawTs === 'number'
                ? rawTs
                : rawTs && typeof rawTs.toMillis === 'function'
                ? rawTs.toMillis()
                : rawTs && typeof rawTs._seconds === 'number'
                ? rawTs._seconds * 1000
                : Date.now();
            const formattedDate = new Intl.DateTimeFormat('es-AR', {
              timeZone: 'America/Argentina/Buenos_Aires',
              day: '2-digit',
              month: 'long',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(dateMs));

            return NextResponse.json({
              success: true,
              receipt: {
                id: cleanId,
                receiptNumber: `REC-${tripId.slice(-6).toUpperCase()}`,
                tripId,
                formattedDate,
                passengerName: t.passengerName || t.userName || 'Pasajero TravelCab',
                origin: t.origin || 'Origen no especificado',
                destination: t.destination || 'Destino no especificado',
                driverName: t.driverName || 'Conductor Oficial TravelCab',
                vehiclePlate: t.vehiclePlate || '',
                paymentMethod: t.paymentMethod || 'Mercado Pago',
                distanceKm: Number(t.distanceKm || 0),
                durationMinutes: Number(t.durationMinutes || 0),
                amount: Number(t.finalPrice || t.estimatedPrice || t.price || 0),
                currency: 'ARS',
                status: t.paymentStatus === 'paid' ? 'Pagado' : 'Emitido',
              },
            });
          }
        }
      }
    }

    return NextResponse.json({ error: 'Comprobante no encontrado.' }, { status: 404 });
  } catch (err: any) {
    console.error('[Receipt Lookup Error]:', err);
    return NextResponse.json(
      { error: 'Error interno al consultar comprobante.' },
      { status: 500 }
    );
  }
}
