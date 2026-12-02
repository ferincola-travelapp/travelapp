import { NextRequest, NextResponse } from 'next/server';
import { requireSupervisorOrAdmin } from '@/lib/api-auth';
import { adminAwareGetDoc } from '@/lib/firebase-admin';
import { sendExpoPushNotifications } from '@/lib/broadcast-dispatcher';

export async function POST(req: NextRequest) {
  const auth = await requireSupervisorOrAdmin(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const {
      title,
      body: messageBody,
      tokens = [],
      userIds = [],
      data = {},
      sound = 'default',
      category = 'general',
    } = body;

    if (!title || !messageBody) {
      return NextResponse.json(
        { error: 'Título y cuerpo del mensaje son requeridos' },
        { status: 400 }
      );
    }

    const pushTokensToSend = new Set<string>(Array.isArray(tokens) ? tokens : []);

    if (Array.isArray(userIds) && userIds.length > 0) {
      for (const uid of userIds) {
        try {
          const [userSnap, driverSnap] = await Promise.all([
            adminAwareGetDoc('users', String(uid), auth.idToken).catch(() => null),
            adminAwareGetDoc('drivers', String(uid), auth.idToken).catch(() => null),
          ]);
          for (const snap of [userSnap, driverSnap]) {
            if (snap?.exists && snap.data()) {
              const d = snap.data();
              if (d.pushToken && typeof d.pushToken === 'string') pushTokensToSend.add(d.pushToken);
              if (d.expoPushToken && typeof d.expoPushToken === 'string') pushTokensToSend.add(d.expoPushToken);
            }
          }
        } catch (err) {
          console.warn(`[Push API] Error fetching token for user ${uid}:`, err);
        }
      }
    }

    const validTokens = Array.from(pushTokensToSend).filter(
      (token) =>
        typeof token === 'string' &&
        (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['))
    );

    if (validTokens.length === 0) {
      return NextResponse.json({
        success: true,
        sentCount: 0,
        message: 'No se encontraron tokens Expo válidos registrados para los destinatarios.',
      });
    }

    const pushRes = await sendExpoPushNotifications({
      tokens: validTokens,
      title,
      message: messageBody,
      soundAlert: sound === 'none' ? 'none' : 'default',
      category,
      data,
    });

    return NextResponse.json({
      success: true,
      sentCount: pushRes.sent,
      failedCount: pushRes.failed,
    });
  } catch (error: any) {
    console.error('[Push API Error]:', error);
    return NextResponse.json(
      { error: error.message || 'Error interno al enviar notificación push' },
      { status: 500 }
    );
  }
}
