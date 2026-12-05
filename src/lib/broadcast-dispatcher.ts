import {
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareAddDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';
import {
  BroadcastAudience,
  BroadcastCampaign,
  BroadcastFilters,
  MessageChannel,
  NotificationAudioType,
  NotificationCategory,
} from '@/types/messaging';

export interface BroadcastInput {
  title: string;
  message: string;
  audience: BroadcastAudience;
  channel: MessageChannel | 'both';
  soundAlert?: NotificationAudioType;
  category?: NotificationCategory;
  specificIds?: string[];
  filters?: BroadcastFilters;
  inAppPopup?: boolean;
  ctaLabel?: string;
  ctaTab?: string;
  createdBy?: string;
  scheduledAt?: number;
}

function normStr(val: unknown): string {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchesFilters(data: Record<string, any>, filters?: BroadcastFilters): boolean {
  if (!filters) return true;

  if (filters.province && filters.province.trim()) {
    const targetProv = normStr(filters.province);
    const userProv = normStr(data.address?.province || data.province || data.region);
    if (!userProv.includes(targetProv)) return false;
  }

  if (filters.city && filters.city.trim()) {
    const targetCity = normStr(filters.city);
    const userCity = normStr(data.address?.city || data.city);
    if (!userCity.includes(targetCity)) return false;
  }

  if (filters.region && filters.region.trim()) {
    const targetReg = normStr(filters.region);
    const haystack = normStr(
      `${data.address?.province || ''} ${data.address?.city || ''} ${data.region || ''} ${data.city || ''}`
    );
    if (!haystack.includes(targetReg)) return false;
  }

  if (filters.gender && filters.gender !== 'all') {
    if (String(data.gender || '').toUpperCase() !== filters.gender) return false;
  }

  if (filters.hasPhoto === 'with_photo') {
    if (!data.photoURL && !data.photoUrl) return false;
  } else if (filters.hasPhoto === 'without_photo') {
    if (data.photoURL || data.photoUrl) return false;
  }

  if (filters.profileCompleted === 'complete') {
    if (!data.profileCompleted && !data.document?.number) return false;
  } else if (filters.profileCompleted === 'incomplete') {
    if (data.profileCompleted || data.document?.number) return false;
  }

  if (typeof filters.minTrips === 'number' && filters.minTrips > 0) {
    if (Number(data.totalTrips ?? 0) < filters.minTrips) return false;
  }

  if (typeof filters.minPoints === 'number' && filters.minPoints > 0) {
    if (Number(data.rewardsPoints ?? 0) < filters.minPoints) return false;
  }

  return true;
}

function isValidExpoToken(token: unknown): token is string {
  return (
    typeof token === 'string' &&
    (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['))
  );
}

function collectTokens(data: Record<string, any>, out: string[]) {
  if (isValidExpoToken(data.pushToken)) out.push(data.pushToken);
  if (isValidExpoToken(data.expoPushToken) && data.expoPushToken !== data.pushToken) {
    out.push(data.expoPushToken);
  }
}

export async function resolveAudienceRecipients(
  audience: BroadcastAudience,
  specificIds: string[] = [],
  filters?: BroadcastFilters,
  authToken?: string
): Promise<{
  pushTokens: string[];
  tokenGroups: string[][];
  targetUserIds: string[];
  manyChatSubscriberIds: string[];
  targetedCount: number;
}> {
  const clientTokens: string[] = [];
  const driverTokens: string[] = [];
  const supervisorTokens: string[] = [];
  const targetUserIds: string[] = [];
  let manyChatSubscriberIds: string[] = [];
  let targetedCount = 0;

  const buildGroups = () => {
    const dedup = (arr: string[]) => Array.from(new Set(arr.filter(isValidExpoToken)));
    const cGroup = dedup(clientTokens);
    const dGroup = dedup(driverTokens);
    const sGroup = dedup(supervisorTokens);
    const tokenGroups = [cGroup, dGroup, sGroup].filter((g) => g.length > 0);
    const pushTokens = Array.from(new Set([...cGroup, ...dGroup, ...sGroup]));
    return { pushTokens, tokenGroups };
  };

  if (audience === 'specific' && specificIds.length > 0) {
    manyChatSubscriberIds = specificIds;
    targetedCount = specificIds.length;
    targetUserIds.push(...specificIds);

    for (const id of specificIds) {
      try {
        const uDoc = await adminAwareGetDoc('users', id, authToken);
        if (uDoc.exists) {
          const uData = uDoc.data() || {};
          collectTokens(uData, clientTokens);
          if (isValidExpoToken(uData.supervisorPushToken)) {
            supervisorTokens.push(uData.supervisorPushToken);
          }
        }
        const dDoc = await adminAwareGetDoc('drivers', id, authToken);
        if (dDoc.exists) collectTokens(dDoc.data() || {}, driverTokens);
        const sDoc = await adminAwareGetDoc('supervisors', id, authToken);
        if (sDoc.exists) collectTokens(sDoc.data() || {}, supervisorTokens);
      } catch (err) {
        console.warn('[Broadcast] Error fetching token for specific id:', id, err);
      }
    }
    const { pushTokens, tokenGroups } = buildGroups();
    return { pushTokens, tokenGroups, targetUserIds, manyChatSubscriberIds, targetedCount };
  }

  try {
    if (audience === 'all' || audience === 'passengers' || audience === 'segmented') {
      const uSnap = await adminAwareGetDocs('users', {}, authToken);
      uSnap.docs.forEach((d) => {
        const data = d.data() || {};
        if (audience === 'segmented' && !matchesFilters(data, filters)) return;
        targetedCount++;
        targetUserIds.push(d.id);
        collectTokens(data, clientTokens);
      });
    }

    if (audience === 'all' || audience === 'drivers') {
      const dSnap = await adminAwareGetDocs('drivers', {}, authToken);
      dSnap.docs.forEach((d) => {
        targetedCount++;
        targetUserIds.push(d.id);
        collectTokens(d.data() || {}, driverTokens);
      });
    }
  } catch (e) {
    console.warn('[Broadcast] Error querying users/drivers:', e);
  }

  // ManyChat subscribers for omnichannel reach when not strictly segmented
  if (audience !== 'segmented') {
    try {
      const constraints: { where?: [string, any, any][] } = {};
      if (audience === 'all') constraints.where = [['status', '!=', 'closed']];
      else if (audience === 'passengers') constraints.where = [['type', '==', 'customer_support']];
      else if (audience === 'drivers') constraints.where = [['type', '==', 'driver_passenger']];

      const convsSnap = await adminAwareGetDocs('conversations', constraints, authToken);
      const seenIds = new Set<string>();
      convsSnap.docs.forEach((d) => {
        const subscriberId = d.data()?.manyChatSubscriberId;
        if (subscriberId && !seenIds.has(subscriberId)) {
          seenIds.add(subscriberId);
          manyChatSubscriberIds.push(subscriberId);
        }
      });
    } catch (err) {
      console.warn('[Broadcast] ManyChat convs query warning:', err);
    }
  }

  const { pushTokens, tokenGroups } = buildGroups();
  return { pushTokens, tokenGroups, targetUserIds, manyChatSubscriberIds, targetedCount };
}

export async function sendExpoPushNotifications({
  tokens,
  tokenGroups,
  title,
  message,
  soundAlert = 'default',
  category = 'general',
  data = {},
}: {
  tokens: string[];
  tokenGroups?: string[][];
  title: string;
  message: string;
  soundAlert?: string;
  category?: string;
  data?: Record<string, any>;
}): Promise<{ sent: number; failed: number; ticketIds: string[]; errors: string[] }> {
  const validTokens = Array.from(new Set(tokens)).filter(isValidExpoToken);

  const normalizedGroups = (
    tokenGroups && tokenGroups.length > 0
      ? tokenGroups.map((g) => Array.from(new Set(g)).filter(isValidExpoToken)).filter((g) => g.length > 0)
      : validTokens.length > 0
      ? [validTokens]
      : []
  );

  if (normalizedGroups.length === 0) {
    return { sent: 0, failed: 0, ticketIds: [], errors: [] };
  }

  const channelId =
    category === 'safety'
      ? 'safety_alerts'
      : soundAlert === 'driver_alert'
      ? 'driver_alerts'
      : 'push_pop_alerts';

  const formattedTitle =
    title.startsWith('📢') || title.startsWith('🎁') || title.startsWith('⚠️') || title.startsWith('🚕') || title.startsWith('🚨')
      ? title
      : `📢 ${title}`;

  let sent = 0;
  let failed = 0;
  const ticketIds: string[] = [];
  const errors: string[] = [];

  const sendChunk = async (batch: string[]) => {
    const messages = batch.map((to) => ({
      to,
      sound: soundAlert === 'none' ? null : 'default',
      title: formattedTitle,
      body: message,
      data: { ...data, category, soundAlert },
      priority: 'high',
      ttl: 86400,
      channelId,
      _displayInForeground: true,
    }));

    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });

      const json: any = await response.json().catch(() => null);
      const rawText = json ? JSON.stringify(json) : '';

      if (
        !response.ok &&
        batch.length > 1 &&
        rawText.includes('PUSH_TOO_MANY_EXPERIENCE_IDS')
      ) {
        console.warn('[Expo Push] Split cross-project batch due to PUSH_TOO_MANY_EXPERIENCE_IDS');
        for (const singleToken of batch) {
          await sendChunk([singleToken]);
        }
        return;
      }

      if (json && Array.isArray(json.data)) {
        for (const ticket of json.data) {
          if (ticket?.status === 'ok') {
            sent++;
            if (typeof ticket.id === 'string' && ticket.id) {
              ticketIds.push(ticket.id);
            }
          } else {
            failed++;
            const errCode = ticket?.details?.error || 'ticket_error';
            const errMsg = `${errCode}: ${ticket?.message || 'Error enviando ticket Expo'}`;
            console.error('[Expo Push Ticket Error]:', errMsg);
            errors.push(errMsg);
          }
        }
        return;
      }

      if (!response.ok) {
        failed += batch.length;
        const apiErrs = Array.isArray(json?.errors)
          ? json.errors.map((e: any) => `${e?.code || response.status}: ${e?.message || 'Error'}`)
          : [`HTTP ${response.status}: ${rawText.slice(0, 180) || 'Expo Push API error'}`];
        console.error('[Expo Push API Error]:', apiErrs);
        errors.push(...apiErrs);
      }
    } catch (e: any) {
      console.error('[Expo Push Send Error]:', e);
      failed += batch.length;
      errors.push(e?.message || 'Network error calling Expo Push API');
    }
  };

  for (const group of normalizedGroups) {
    for (let i = 0; i < group.length; i += 100) {
      await sendChunk(group.slice(i, i + 100));
    }
  }

  return {
    sent,
    failed,
    ticketIds,
    errors: Array.from(new Set(errors)),
  };
}

async function sendViaManyChatBroadcast(
  subscriberIds: string[],
  message: string
): Promise<{ sent: number; failed: number }> {
  const token = process.env.MANYCHAT_API_TOKEN;
  if (!token || token === 'TU_MANYCHAT_API_TOKEN_AQUI') {
    return { sent: 0, failed: subscriberIds.length };
  }

  let sent = 0;
  let failed = 0;

  for (const subscriberId of subscriberIds) {
    try {
      const response = await fetch('https://api.manychat.com/fb/sending/sendContent', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subscriber_id: subscriberId,
          data: {
            version: 'v2',
            content: {
              messages: [{ type: 'text', text: message }],
            },
          },
          message_tag: 'ACCOUNT_UPDATE',
        }),
      });
      if (response.ok) sent++;
      else failed++;
    } catch {
      failed++;
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  return { sent, failed };
}

/**
 * Executes delivery for an existing or freshly created broadcast campaign.
 */
export async function executeBroadcastDelivery(
  campaignId: string,
  input: BroadcastInput,
  authToken?: string
): Promise<{
  stats: BroadcastCampaign['stats'];
  expoPushSent: number;
  expoPushFailed: number;
  expoPushErrors: string[];
  expoTicketIds: string[];
  manyChatEnabled: boolean;
}> {
  const {
    title,
    message,
    audience,
    channel,
    soundAlert = 'default',
    category = 'general',
    specificIds = [],
    filters,
    inAppPopup = true,
    ctaLabel,
    ctaTab,
  } = input;

  const { pushTokens, tokenGroups, targetUserIds, manyChatSubscriberIds, targetedCount } =
    await resolveAudienceRecipients(audience, specificIds, filters, authToken);

  // Create in-app notification document for live pop-ups inside mobile apps
  let pushNotificationDocId = '';
  if (channel === 'push' || channel === 'both' || channel === 'internal') {
    const resolvedTarget =
      audience === 'drivers'
        ? 'drivers'
        : audience === 'passengers' || audience === 'segmented'
        ? 'passengers'
        : 'all';
    const singleTargetUid =
      (audience === 'specific' || audience === 'segmented') && targetUserIds.length === 1
        ? targetUserIds[0]
        : null;

    const notifDoc = await adminAwareAddDoc(
      'notifications',
      {
        title: title.startsWith('📢') || title.startsWith('🎁') ? title : `📢 ${title}`,
        message,
        timestamp: Date.now(),
        createdAt: Date.now(),
        read: false,
        type: category === 'promo' ? 'promo' : 'alert',
        soundAlert,
        category,
        broadcastId: campaignId,
        target: resolvedTarget,
        audience,
        inAppPopup,
        ctaLabel: ctaLabel || null,
        ctaTab: ctaTab || null,
        specificIds:
          audience === 'specific'
            ? specificIds
            : audience === 'segmented'
            ? targetUserIds
            : null,
        userId: singleTargetUid,
        targetUserId: singleTargetUid,
      },
      authToken
    );
    pushNotificationDocId = notifDoc.id;
  }

  let expoPushStats: { sent: number; failed: number; ticketIds: string[]; errors: string[] } = {
    sent: 0,
    failed: 0,
    ticketIds: [],
    errors: [],
  };
  if ((channel === 'push' || channel === 'both') && pushTokens.length > 0) {
    expoPushStats = await sendExpoPushNotifications({
      tokens: pushTokens,
      tokenGroups,
      title,
      message,
      soundAlert,
      category,
      data: {
        broadcastId: campaignId,
        notificationId: pushNotificationDocId,
        audience,
        category,
        inAppPopup,
        ctaLabel: ctaLabel || '',
        ctaTab: ctaTab || '',
      },
    });
  }

  let manyChatStats = { sent: 0, failed: 0 };
  if ((channel === 'whatsapp' || channel === 'both') && manyChatSubscriberIds.length > 0) {
    manyChatStats = await sendViaManyChatBroadcast(manyChatSubscriberIds, message);
  }

  const finalStats: BroadcastCampaign['stats'] = {
    targeted: targetedCount,
    sent:
      channel === 'internal'
        ? targetedCount
        : expoPushStats.sent + manyChatStats.sent,
    delivered: expoPushStats.sent + manyChatStats.sent,
    read: 0,
  };

  await adminAwareUpdateDoc(
    'broadcastCampaigns',
    campaignId,
    {
      status: 'sent',
      sentAt: Date.now(),
      stats: finalStats,
      expoPushSent: expoPushStats.sent,
      expoPushFailed: expoPushStats.failed,
      ...(expoPushStats.errors.length > 0 ? { expoPushErrors: expoPushStats.errors } : {}),
    },
    authToken
  );

  return {
    stats: finalStats,
    expoPushSent: expoPushStats.sent,
    expoPushFailed: expoPushStats.failed,
    expoPushErrors: expoPushStats.errors,
    expoTicketIds: expoPushStats.ticketIds,
    manyChatEnabled:
      Boolean(process.env.MANYCHAT_API_TOKEN) &&
      process.env.MANYCHAT_API_TOKEN !== 'TU_MANYCHAT_API_TOKEN_AQUI',
  };
}
