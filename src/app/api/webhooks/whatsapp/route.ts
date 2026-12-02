// =============================================================================
// META WHATSAPP WEBHOOK — TravelApp Ecosystem
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { serverGetDocs, serverAddDoc, serverSetDoc } from '@/lib/firestore-server';
import { MessageChannel } from '@/types/messaging';
import { processTravisMessage, detectDetailedBusinessUnit } from '@/lib/travis-engine';
import {
  getMetaWhatsAppConfig,
  sendWhatsAppTextMessage,
  sendWhatsAppInteractiveButtons,
  markWhatsAppMessageAsRead,
  fetchMetaMediaAsBase64,
} from '@/lib/meta-whatsapp';
import { handleMetaSocialWebhookPayload } from '@/lib/meta-social-webhook';

export const maxDuration = 60;

function verifyMetaHubSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  if (!appSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[Meta Webhook] META_APP_SECRET no configurado en producción.');
      return false;
    }
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const receivedHex = signatureHeader.slice(7).trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(receivedHex)) return false;
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(receivedHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const { verifyToken } = getMetaWhatsAppConfig();

  if (verifyToken && mode === 'subscribe' && token === verifyToken) {
    console.log('[Meta Webhook] Verificado con éxito por Meta.');
    return new NextResponse(challenge, { status: 200 });
  }
  console.warn('[Meta Webhook] Token de verificación inválido.');
  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get('x-hub-signature-256');
    if (!verifyMetaHubSignature(rawBody, sig)) {
      return NextResponse.json({ error: 'Invalid Meta signature' }, { status: 401 });
    }

    const body = JSON.parse(rawBody || '{}');

    if (body.object === 'instagram' || body.object === 'page') {
      return await handleMetaSocialWebhookPayload(body);
    }

    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const val = change?.value;

    if (val?.statuses && !val?.messages) {
      return NextResponse.json({ status: 'status_ack' });
    }

    const msg = val?.messages?.[0];
    if (!msg) {
      return NextResponse.json({ status: 'ignored' });
    }

    const phone_number_id = val.metadata?.phone_number_id;
    const from = msg.from;
    const senderName = val.contacts?.[0]?.profile?.name || `Usuario (${from})`;
    const channel: MessageChannel = 'whatsapp';
    const messageId = msg.id;

    if (messageId) {
      markWhatsAppMessageAsRead(messageId, { phoneNumberId: phone_number_id }).catch(() => {});
    }

    let userMessage = '';
    let audioInput: { base64: string; mimeType: string } | undefined = undefined;

    if (msg.type === 'text') {
      userMessage = msg.text?.body || '';
    } else if (msg.type === 'audio') {
      const audioId = msg.audio?.id;
      if (audioId) {
        try {
          const audioData = await fetchMetaMediaAsBase64(audioId);
          if (audioData) {
            audioInput = audioData;
            userMessage = '[Nota de voz de WhatsApp recibida]';
          } else {
            userMessage = 'Te envié un mensaje de voz pero no se pudo reproducir.';
          }
        } catch {
          userMessage = 'Te envié un mensaje de voz.';
        }
      }
    } else if (msg.type === 'location') {
      const lat = msg.location?.latitude;
      const lng = msg.location?.longitude;
      const address = msg.location?.address || '';
      const name = msg.location?.name || '';
      userMessage = `Mi ubicación actual es: ${name ? name + ' - ' : ''}${address} (Coordenadas: ${lat}, ${lng})`;
    } else if (msg.type === 'interactive') {
      if (msg.interactive?.type === 'button_reply') {
        userMessage = msg.interactive.button_reply?.title || '';
      } else if (msg.interactive?.type === 'list_reply') {
        userMessage = msg.interactive.list_reply?.title || '';
      }
    } else if (msg.type === 'image') {
      userMessage = msg.image?.caption || 'Te comparto esta foto.';
    }

    if (!userMessage && !audioInput) {
      return NextResponse.json({ status: 'no_supported_content' });
    }

    const businessUnit = detectDetailedBusinessUnit(userMessage);
    const conversationId = `wa_${from}`;

    let history: { role: 'user' | 'assistant'; content: string }[] = [];
    try {
      const historySnap = await serverGetDocs(`conversations/${conversationId}/messages`, {
        orderBy: [['timestamp', 'asc']],
        limit: 8,
      });

      if (historySnap?.docs && historySnap.docs.length > 0) {
        history = historySnap.docs.map((d: any) => {
          const data = typeof d.data === 'function' ? d.data() : d;
          return {
            role: data.sender?.role === 'customer' ? 'user' : 'assistant',
            content: data.content || '',
          };
        });
      }
    } catch {
      // ignore
    }

    const travisResult = await processTravisMessage(
      userMessage,
      history,
      businessUnit,
      conversationId,
      audioInput
    );

    const travisReply = travisResult.response;

    if (travisReply) {
      if (travisResult.buttons && travisResult.buttons.length > 0) {
        await sendWhatsAppInteractiveButtons(from, travisReply, travisResult.buttons, {
          phoneNumberId: phone_number_id,
        });
      } else {
        await sendWhatsAppTextMessage(from, travisReply, { phoneNumberId: phone_number_id });
      }
    }

    try {
      const now = Date.now();
      await serverAddDoc(`conversations/${conversationId}/messages`, {
        conversationId,
        sender: { id: from, name: senderName, role: 'customer' },
        content: userMessage,
        timestamp: now,
        type: msg.type === 'audio' ? 'audio' : 'text',
        channel,
        isRead: true,
      });

      if (travisReply) {
        await serverAddDoc(`conversations/${conversationId}/messages`, {
          conversationId,
          sender: { id: 'travis', name: 'Travis IA', role: 'travis' },
          content: travisReply,
          timestamp: now + 1,
          type: 'text',
          channel,
          isRead: false,
        });
      }

      await serverSetDoc('conversations', conversationId, {
        channel,
        status: 'bot',
        customerName: senderName,
        externalId: from,
        participants: [
          { id: from, name: senderName, role: 'customer', phone: from },
          { id: 'travis', name: 'Travis IA', role: 'travis' },
        ],
        lastMessage: (travisReply || userMessage).substring(0, 120),
        lastMessageAt: now,
        unreadCount: 0,
        metadata: {
          businessUnit: travisResult.businessUnit || businessUnit,
          passengerName: senderName,
        },
        updatedAt: now,
      });

      await serverAddDoc('leads', {
        customerName: senderName,
        phone: from,
        origin: 'WhatsApp',
        status: 'Nuevos',
        customerStatus: 'Prospecto',
        customerLevel: 1,
        businessUnit: travisResult.businessUnit || businessUnit,
        conversationId,
        createdAt: now,
        lastInteraction: now,
      });
    } catch (saveErr) {
      console.warn('[Meta Webhook] Aviso al persistir conversación en Firestore (no crítico):', saveErr);
    }

    return NextResponse.json({ status: 'success' });
  } catch (error: any) {
    console.error('[Meta Webhook] Error fatal procesando notificación:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
