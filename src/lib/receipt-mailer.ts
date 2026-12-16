import nodemailer from 'nodemailer';
import { adminAwareGetDoc, adminAwareSetDoc, adminAwareUpdateDoc } from '@/lib/firebase-admin';

export interface ReceiptInput {
  tripId?: string;
  passengerEmail: string;
  passengerName?: string;
  amount: number;
  origin?: string;
  destination?: string;
  driverName?: string;
  vehiclePlate?: string;
  paymentMethod?: string;
  distanceKm?: number;
  durationMinutes?: number;
  date?: string;
}

export interface ReceiptRecord {
  id: string;
  receiptNumber: string;
  tripId: string;
  passengerEmail: string;
  passengerName: string;
  amount: number;
  currency: 'ARS';
  origin: string;
  destination: string;
  driverName: string;
  vehiclePlate: string;
  paymentMethod: string;
  distanceKm: number;
  durationMinutes: number;
  issuedAt: number;
  formattedDate: string;
  status: string;
  emailDeliveryStatus: 'sent' | 'pending_smtp_config' | 'error';
  sentAt?: number;
  emailError?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatArs(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

export function buildReceiptHtml(receipt: ReceiptRecord, receiptUrl: string): string {
  const safeUrl = escapeHtml(receiptUrl);
  const formattedTotal = escapeHtml(formatArs(receipt.amount));

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Comprobante ${escapeHtml(receipt.receiptNumber)} — TravelCab</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr>
      <td style="background:#0A2A5B;padding:24px 28px;color:#ffffff;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td>
              <div style="font-size:22px;font-weight:800;letter-spacing:0.6px;">
                TRAVEL<span style="color:#FF5A19;">CAB</span>
              </div>
              <div style="font-size:11px;color:#cbd5e1;margin-top:4px;">
                Comprobante Digital de Viaje · TravelApp S.A.S.
              </div>
            </td>
            <td align="right" style="vertical-align:top;">
              <span style="display:inline-block;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.25);padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;color:#ffffff;">
                ${escapeHtml(receipt.receiptNumber)}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding:24px 28px;">
        <div style="font-size:13px;color:#475569;margin-bottom:6px;">
          Hola <strong>${escapeHtml(receipt.passengerName)}</strong>, ¡gracias por viajar con TravelCab!
        </div>
        <div style="font-size:12px;color:#64748b;margin-bottom:20px;">
          Fecha de emisión: ${escapeHtml(receipt.formattedDate)}
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:18px;text-align:center;margin-bottom:20px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">
            Importe Total Abonado
          </div>
          <div style="font-size:30px;font-weight:800;color:#0A2A5B;margin-top:4px;">
            ${formattedTotal}
          </div>
          <div style="font-size:12px;color:#0f172a;font-weight:600;margin-top:4px;">
            Medio de pago: ${escapeHtml(receipt.paymentMethod)}
          </div>
        </div>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border-collapse:collapse;margin-bottom:22px;">
          <tr>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;width:36%;">Origen</td>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;text-align:right;">${escapeHtml(receipt.origin)}</td>
          </tr>
          <tr>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Destino</td>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;text-align:right;">${escapeHtml(receipt.destination)}</td>
          </tr>
          <tr>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Conductor</td>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;text-align:right;">${escapeHtml(receipt.driverName)}</td>
          </tr>
          ${
            receipt.vehiclePlate
              ? `<tr>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;color:#64748b;">Patente</td>
            <td style="padding:9px 0;border-bottom:1px solid #f1f5f9;font-weight:700;color:#0A2A5B;text-align:right;font-family:monospace;">${escapeHtml(receipt.vehiclePlate)}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding:9px 0;color:#64748b;">Recorrido</td>
            <td style="padding:9px 0;font-weight:600;color:#0f172a;text-align:right;">
              ${Number(receipt.distanceKm || 0).toFixed(1)} km · ${Math.round(Number(receipt.durationMinutes || 0))} min
            </td>
          </tr>
        </table>

        <div style="text-align:center;">
          <a href="${safeUrl}" target="_blank" rel="noreferrer" style="display:inline-block;background:#FF5A19;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:12px;">
            Ver o Descargar Comprobante PDF
          </a>
        </div>
      </td>
    </tr>

    <tr>
      <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;text-align:center;line-height:1.5;">
        TravelApp S.A.S. · CUIT 30-71922034-3 · San Miguel de Tucumán, Argentina<br />
        Conservá este correo como comprobante de traslado. Consultas: hola@travelapp.ar
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function issueAndSendTripReceipt(input: ReceiptInput): Promise<{
  receipt: ReceiptRecord;
  receiptUrl: string;
  emailSent: boolean;
  alreadySent: boolean;
  emailDeliveryStatus: ReceiptRecord['emailDeliveryStatus'];
}> {
  const cleanEmail = String(input.passengerEmail || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Email de pasajero válido es requerido para emitir el comprobante.');
  }

  const rawTripId = String(input.tripId || '').trim();
  const hasRealTripId = Boolean(rawTripId && !rawTripId.startsWith('TRIP-'));
  const sanitizedTripId = rawTripId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const receiptId = hasRealTripId ? `trip_${sanitizedTripId}` : `rec_${Date.now()}`;
  const receiptUrl = `https://www.travelapp.ar/recibo/${encodeURIComponent(receiptId)}`;

  // Idempotencia: si ya fue emitido y enviado para este viaje, no reenviar
  const existingSnap = await adminAwareGetDoc('receipts', receiptId).catch(() => null);
  if (existingSnap?.exists && existingSnap.data()) {
    const existingData = existingSnap.data() as ReceiptRecord;
    if (existingData.emailDeliveryStatus === 'sent') {
      return {
        receipt: { ...existingData, id: receiptId },
        receiptUrl,
        emailSent: true,
        alreadySent: true,
        emailDeliveryStatus: 'sent',
      };
    }
  }

  const now = Date.now();
  const formattedDate =
    input.date ||
    new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(now));

  const receiptRecord: ReceiptRecord = {
    id: receiptId,
    receiptNumber:
      (existingSnap?.exists && existingSnap.data()?.receiptNumber) ||
      `REC-${String(now).slice(-6)}`,
    tripId: rawTripId || receiptId,
    passengerEmail: cleanEmail,
    passengerName: String(input.passengerName || 'Pasajero TravelCab').trim(),
    amount: Number(input.amount) || 0,
    currency: 'ARS',
    origin: String(input.origin || 'Origen no especificado').trim(),
    destination: String(input.destination || 'Destino no especificado').trim(),
    driverName: String(input.driverName || 'Conductor Oficial TravelCab').trim(),
    vehiclePlate: String(input.vehiclePlate || '').trim().toUpperCase(),
    paymentMethod: String(input.paymentMethod || 'Efectivo').trim(),
    distanceKm: Number(input.distanceKm) || 0,
    durationMinutes: Number(input.durationMinutes) || 0,
    issuedAt: (existingSnap?.exists && existingSnap.data()?.issuedAt) || now,
    formattedDate,
    status: 'Emitido',
    emailDeliveryStatus: 'pending_smtp_config',
  };

  await adminAwareSetDoc('receipts', receiptId, receiptRecord, true).catch((err) => {
    console.warn('[RECEIPT MAILER] No se pudo guardar borrador en Firestore:', err);
  });

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpFrom = (
    process.env.SMTP_FROM ||
    (smtpUser ? `TravelCab Comprobantes <${smtpUser}>` : 'TravelCab Comprobantes <comprobantes@travelapp.ar>')
  ).trim();

  if (!smtpUser || !smtpPass) {
    return {
      receipt: receiptRecord,
      receiptUrl,
      emailSent: false,
      alreadySent: false,
      emailDeliveryStatus: 'pending_smtp_config',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      from: smtpFrom,
      to: cleanEmail,
      subject: `Tu comprobante de viaje TravelCab · ${receiptRecord.receiptNumber}`,
      html: buildReceiptHtml(receiptRecord, receiptUrl),
    });

    receiptRecord.emailDeliveryStatus = 'sent';
    receiptRecord.status = 'Enviado';
    receiptRecord.sentAt = Date.now();
    await adminAwareUpdateDoc('receipts', receiptId, {
      emailDeliveryStatus: 'sent',
      status: 'Enviado',
      sentAt: receiptRecord.sentAt,
    }).catch(() => {});

    return {
      receipt: receiptRecord,
      receiptUrl,
      emailSent: true,
      alreadySent: false,
      emailDeliveryStatus: 'sent',
    };
  } catch (mailErr: any) {
    const errMsg = String(mailErr?.message || 'SMTP delivery failed').slice(0, 240);
    console.error('[RECEIPT MAILER] Error enviando SMTP:', errMsg);
    receiptRecord.emailDeliveryStatus = 'error';
    receiptRecord.emailError = errMsg;
    await adminAwareUpdateDoc('receipts', receiptId, {
      emailDeliveryStatus: 'error',
      emailError: errMsg,
    }).catch(() => {});

    return {
      receipt: receiptRecord,
      receiptUrl,
      emailSent: false,
      alreadySent: false,
      emailDeliveryStatus: 'error',
    };
  }
}
