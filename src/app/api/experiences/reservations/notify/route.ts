import { NextRequest, NextResponse } from 'next/server';
import { requireSupervisorOrAdmin } from '@/lib/api-auth';
import { sendWhatsAppTextMessage } from '@/lib/meta-whatsapp';

// POST /api/experiences/reservations/notify
// Envía avisos operativos (Voucher QR, Pick-up, Orden de Servicio a Guía, Aviso a Hotel)
// vía Meta WhatsApp Cloud API si está configurado; caso contrario devuelve fallbackUrl wa.me.
export async function POST(req: NextRequest) {
  const auth = await requireSupervisorOrAdmin(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const recipientPhone = String(body.recipientPhone || '').trim();
    const message = String(body.message || '').trim();
    const previewUrl = Boolean(body.previewUrl ?? true);

    if (!recipientPhone || !message) {
      return NextResponse.json(
        { success: false, error: 'Se requiere teléfono destinatario y mensaje.' },
        { status: 400 }
      );
    }

    const cleanDigits = recipientPhone.replace(/\D/g, '');
    const waDigits =
      cleanDigits.length === 10
        ? `549${cleanDigits}`
        : cleanDigits.startsWith('0')
        ? `549${cleanDigits.slice(1)}`
        : cleanDigits;
    const fallbackUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;

    const waResult = await sendWhatsAppTextMessage(waDigits, message, { previewUrl });

    return NextResponse.json({
      success: true,
      deliveredViaApi: waResult.success,
      fallbackUrl,
      apiError: waResult.success ? null : waResult.error || 'WhatsApp Cloud API no disponible',
      actor: auth.user.email || auth.user.uid,
    });
  } catch (error: any) {
    console.error('[API /experiences/reservations/notify] Error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Error enviando notificación operativa.' },
      { status: 500 }
    );
  }
}
