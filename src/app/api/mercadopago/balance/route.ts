import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { adminAwareGetDocs } from '@/lib/firebase-admin';

interface MpAccountStatus {
  configured: boolean;
  connected: boolean;
  statusCode?: number;
  nickname?: string;
  email?: string;
  collectorId?: string;
  cuit?: string;
  isTestUser?: boolean;
  error?: string;
}

async function probeMpAccount(token?: string): Promise<MpAccountStatus> {
  if (!token || token.includes('TU_ACCESS_TOKEN') || token.includes('placeholder')) {
    return { configured: false, connected: false };
  }
  const tokenPrefixTest = token.startsWith('TEST-');
  try {
    const res = await fetch('https://api.mercadopago.com/users/me', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        configured: true,
        connected: false,
        statusCode: res.status,
        error: `HTTP ${res.status}`,
      };
    }
    const userData = await res.json();
    const nickname = userData?.company?.corporate_name || userData?.nickname || undefined;
    const isTestUser =
      tokenPrefixTest || String(userData?.nickname || '').startsWith('TESTUSER');
    return {
      configured: true,
      connected: true,
      statusCode: res.status,
      nickname,
      email: userData?.email || undefined,
      collectorId: userData?.id ? String(userData.id) : undefined,
      cuit: userData?.company?.identification || userData?.identification?.number || undefined,
      isTestUser,
    };
  } catch (err: any) {
    return {
      configured: true,
      connected: false,
      error: err?.message || 'Network error',
    };
  }
}

interface MpSlotDefinition {
  slotId: string;
  envKey: string;
  label: string;
  token?: string;
}

interface MpCollectorSlotStatus {
  slotId: string;
  envKey: string;
  label: string;
  configured: boolean;
  connected: boolean;
  isSharedWithPrimary: boolean;
  nickname?: string;
  email?: string;
  collectorId?: string;
  cuit?: string;
  isTestUser?: boolean;
  availableBalance: number;
  unavailableBalance: number;
  totalAmount: number;
  error?: string;
}

async function fetchMpAccountBalance(token: string, collectorId?: string) {
  if (!collectorId) return null;
  try {
    const balRes = await fetch(
      `https://api.mercadopago.com/users/${collectorId}/mercadopago_account/balance`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      }
    );
    if (!balRes.ok) return null;
    const balData = await balRes.json();
    if (
      typeof balData?.available_balance === 'number' ||
      typeof balData?.total_amount === 'number'
    ) {
      const availableBalance = Number(balData.available_balance ?? balData.total_amount ?? 0);
      const unavailableBalance = Number(balData.unavailable_balance ?? 0);
      const totalAmount = Number(
        balData.total_amount ?? availableBalance + unavailableBalance
      );
      return { availableBalance, unavailableBalance, totalAmount };
    }
  } catch (err) {
    console.warn('[MP Balance API] Error al consultar account/balance:', err);
  }
  return null;
}

// GET /api/mercadopago/balance
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const accessToken = process.env.MP_ACCESS_TOKEN;
    const marketplaceToken = process.env.MP_MARKETPLACE_ACCESS_TOKEN;

    const [primaryAccount, marketplaceAccount] = await Promise.all([
      probeMpAccount(accessToken),
      probeMpAccount(marketplaceToken),
    ]);

    const slotDefinitions: MpSlotDefinition[] = [
      {
        slotId: 'mp_primary',
        envKey: 'MP_ACCESS_TOKEN',
        label: 'Mercado Pago Principal (Ecosistema)',
        token: process.env.MP_ACCESS_TOKEN,
      },
      {
        slotId: 'mp_marketplace',
        envKey: 'MP_MARKETPLACE_ACCESS_TOKEN',
        label: 'Mercado Pago TravelCab / Split',
        token: process.env.MP_MARKETPLACE_ACCESS_TOKEN,
      },
      {
        slotId: 'mp_travelmarket',
        envKey: 'MP_TRAVELMARKET_ACCESS_TOKEN',
        label: 'Mercado Pago TravelApp Turismo',
        token: process.env.MP_TRAVELMARKET_ACCESS_TOKEN,
      },
      {
        slotId: 'mp_experience',
        envKey: 'MP_EXPERIENCE_ACCESS_TOKEN',
        label: 'Mercado Pago Experience',
        token: process.env.MP_EXPERIENCE_ACCESS_TOKEN,
      },
      {
        slotId: 'mp_lunaviajera',
        envKey: 'MP_LUNAVIAJERA_ACCESS_TOKEN',
        label: 'Mercado Pago Luna Viajera',
        token: process.env.MP_LUNAVIAJERA_ACCESS_TOKEN,
      },
    ];

    if (!primaryAccount.configured) {
      const unconfiguredSlots: MpCollectorSlotStatus[] = slotDefinitions.map((s) => ({
        slotId: s.slotId,
        envKey: s.envKey,
        label: s.label,
        configured: false,
        connected: false,
        isSharedWithPrimary: false,
        availableBalance: 0,
        unavailableBalance: 0,
        totalAmount: 0,
      }));
      return NextResponse.json({
        success: true,
        connected: false,
        isReal: false,
        isSimulated: true,
        environment: 'disconnected',
        balanceSource: 'unconfigured',
        error: 'MP_ACCESS_TOKEN no configurado en el servidor.',
        balance: {
          total_amount: 0,
          available_balance: 0,
          unavailable_balance: 0,
          currency_id: 'ARS',
        },
        approvedPaymentsCount: 0,
        approvedPaymentsTotal: 0,
        recentPayments: [],
        marketplace: marketplaceAccount,
        unitCollectors: unconfiguredSlots,
        user: null,
        updatedAt: new Date().toISOString(),
      });
    }

    if (!primaryAccount.connected) {
      return NextResponse.json({
        success: true,
        connected: false,
        isReal: false,
        environment: 'disconnected',
        balanceSource: 'error',
        error: `Mercado Pago rechazó MP_ACCESS_TOKEN (${primaryAccount.error || 'error de conexión'})`,
        balance: {
          total_amount: 0,
          available_balance: 0,
          unavailable_balance: 0,
          currency_id: 'ARS',
        },
        approvedPaymentsCount: 0,
        approvedPaymentsTotal: 0,
        recentPayments: [],
        marketplace: marketplaceAccount,
        unitCollectors: [],
        user: null,
        updatedAt: new Date().toISOString(),
      });
    }

    let availableBalance = 0;
    let unavailableBalance = 0;
    let totalAmount = 0;
    let balanceSource:
      | 'mp_account_balance'
      | 'mp_approved_payments'
      | 'firestore_ledger'
      | 'mp_account_zero' = 'mp_account_zero';

    if (primaryAccount.collectorId && accessToken) {
      const bal = await fetchMpAccountBalance(accessToken, primaryAccount.collectorId);
      if (bal) {
        availableBalance = bal.availableBalance;
        unavailableBalance = bal.unavailableBalance;
        totalAmount = bal.totalAmount;
        balanceSource = 'mp_account_balance';
      }
    }

    let approvedPaymentsCount = 0;
    let approvedPaymentsTotal = 0;
    let approvedPaymentsNetTotal = 0;
    let approvedPayments: Array<{
      id: string;
      dateApprovedMs: number;
      grossAmount: number;
      netAmount: number;
    }> = [];
    let recentPayments: Array<{
      id: string;
      date_approved: string | null;
      transaction_amount: number;
      net_amount: number;
      description: string;
      payment_method_id: string | null;
      payer_email: string | null;
    }> = [];

    try {
      const paymentsRes = await fetch(
        'https://api.mercadopago.com/v1/payments/search?status=approved&sort=date_created&criteria=desc&limit=50',
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        }
      );
      if (paymentsRes.ok) {
        const paymentsData = await paymentsRes.json();
        const results = Array.isArray(paymentsData.results) ? paymentsData.results : [];
        approvedPaymentsCount = Number(paymentsData?.paging?.total ?? results.length);
        approvedPayments = results.map((p: any) => {
          const grossAmount = Number(p.transaction_amount || 0);
          const refunded = Number(p.transaction_amount_refunded || 0);
          const rawNet = Number(
            p.transaction_details?.net_received_amount ?? p.transaction_amount ?? 0
          );
          const netAmount = Math.max(0, Math.round((rawNet - refunded) * 100) / 100);
          const dateStr = p.date_approved || p.date_created || '';
          const parsedMs = dateStr ? Date.parse(String(dateStr)) : 0;
          return {
            id: String(p.id),
            dateApprovedMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
            grossAmount,
            netAmount,
          };
        });
        approvedPaymentsTotal =
          Math.round(approvedPayments.reduce((sum, p) => sum + p.grossAmount, 0) * 100) / 100;
        approvedPaymentsNetTotal =
          Math.round(approvedPayments.reduce((sum, p) => sum + p.netAmount, 0) * 100) / 100;
        recentPayments = results.slice(0, 5).map((p: any, idx: number) => ({
          id: String(p.id),
          date_approved: p.date_approved || p.date_created || null,
          transaction_amount: Number(p.transaction_amount || 0),
          net_amount: approvedPayments[idx]?.netAmount ?? Number(p.transaction_amount || 0),
          description: p.description || p.statement_descriptor || 'Cobro TravelApp',
          payment_method_id: p.payment_method_id || null,
          payer_email: p.payer?.email || null,
        }));
      }
    } catch (err) {
      console.warn('[MP Balance API] Error al buscar pagos aprobados:', err);
    }

    let dbLedgerTotal = 0;
    try {
      const qSnap = await adminAwareGetDocs(
        'cash_movements',
        { where: [['source', '==', 'mercadopago_ipn']] },
        auth.idToken
      );
      qSnap.docs.forEach((docSnap) => {
        dbLedgerTotal += Number(docSnap.data().amount || 0);
      });
    } catch {
      // ignore
    }

    if (balanceSource !== 'mp_account_balance') {
      if (approvedPaymentsNetTotal > 0 || approvedPaymentsTotal > 0) {
        balanceSource = 'mp_approved_payments';
        totalAmount = approvedPaymentsNetTotal;
        availableBalance = approvedPaymentsNetTotal;
      } else if (dbLedgerTotal > 0) {
        balanceSource = 'firestore_ledger';
        totalAmount = dbLedgerTotal;
        availableBalance = dbLedgerTotal;
      } else {
        balanceSource = 'mp_account_zero';
        totalAmount = 0;
        availableBalance = 0;
      }
    }

    // Evaluar ranuras multi-cuenta de Mercado Pago sin duplicar llamadas ni saldos si comparten token/collectorId
    const seenTokens = new Map<string, MpCollectorSlotStatus>();
    const seenCollectorIds = new Set<string>();

    const primarySlot: MpCollectorSlotStatus = {
      slotId: 'mp_primary',
      envKey: 'MP_ACCESS_TOKEN',
      label: 'Mercado Pago Principal (Ecosistema)',
      configured: true,
      connected: true,
      isSharedWithPrimary: false,
      nickname: primaryAccount.nickname,
      email: primaryAccount.email,
      collectorId: primaryAccount.collectorId,
      cuit: primaryAccount.cuit,
      isTestUser: Boolean(primaryAccount.isTestUser),
      availableBalance: Number(availableBalance),
      unavailableBalance: Number(unavailableBalance),
      totalAmount: Number(totalAmount),
    };
    if (accessToken) seenTokens.set(accessToken.trim(), primarySlot);
    if (primaryAccount.collectorId) seenCollectorIds.add(primaryAccount.collectorId);

    const unitCollectors: MpCollectorSlotStatus[] = [primarySlot];

    for (const def of slotDefinitions.slice(1)) {
      const cleanToken = (def.token || '').trim();
      if (!cleanToken || cleanToken.includes('TU_ACCESS_TOKEN') || cleanToken.includes('placeholder')) {
        unitCollectors.push({
          slotId: def.slotId,
          envKey: def.envKey,
          label: def.label,
          configured: false,
          connected: false,
          isSharedWithPrimary: false,
          availableBalance: 0,
          unavailableBalance: 0,
          totalAmount: 0,
        });
        continue;
      }

      const cachedByToken = seenTokens.get(cleanToken);
      if (cachedByToken) {
        unitCollectors.push({
          ...cachedByToken,
          slotId: def.slotId,
          envKey: def.envKey,
          label: def.label,
          isSharedWithPrimary: true,
        });
        continue;
      }

      const probed =
        def.slotId === 'mp_marketplace' ? marketplaceAccount : await probeMpAccount(cleanToken);

      if (!probed.connected) {
        const failedSlot: MpCollectorSlotStatus = {
          slotId: def.slotId,
          envKey: def.envKey,
          label: def.label,
          configured: probed.configured,
          connected: false,
          isSharedWithPrimary: false,
          error: probed.error,
          availableBalance: 0,
          unavailableBalance: 0,
          totalAmount: 0,
        };
        seenTokens.set(cleanToken, failedSlot);
        unitCollectors.push(failedSlot);
        continue;
      }

      const isSharedCollector = Boolean(
        probed.collectorId && seenCollectorIds.has(probed.collectorId)
      );

      let slotBal = { availableBalance: 0, unavailableBalance: 0, totalAmount: 0 };
      if (isSharedCollector) {
        slotBal = {
          availableBalance: Number(availableBalance),
          unavailableBalance: Number(unavailableBalance),
          totalAmount: Number(totalAmount),
        };
      } else {
        const fetchedBal = await fetchMpAccountBalance(cleanToken, probed.collectorId);
        if (fetchedBal) slotBal = fetchedBal;
        if (probed.collectorId) seenCollectorIds.add(probed.collectorId);
      }

      const builtSlot: MpCollectorSlotStatus = {
        slotId: def.slotId,
        envKey: def.envKey,
        label: def.label,
        configured: true,
        connected: true,
        isSharedWithPrimary: isSharedCollector,
        nickname: probed.nickname,
        email: probed.email,
        collectorId: probed.collectorId,
        cuit: probed.cuit,
        isTestUser: Boolean(probed.isTestUser),
        availableBalance: slotBal.availableBalance,
        unavailableBalance: slotBal.unavailableBalance,
        totalAmount: slotBal.totalAmount,
      };
      seenTokens.set(cleanToken, builtSlot);
      unitCollectors.push(builtSlot);
    }

    const environment = primaryAccount.isTestUser ? 'sandbox' : 'production';
    console.info(
      `[MP Balance] connected=true env=${environment} collectorId=${primaryAccount.collectorId || 'unknown'} source=${balanceSource}`
    );

    return NextResponse.json({
      success: true,
      connected: true,
      isReal: !primaryAccount.isTestUser,
      environment,
      balanceSource,
      balance: {
        total_amount: Number(totalAmount),
        available_balance: Number(availableBalance),
        unavailable_balance: Number(unavailableBalance),
        currency_id: 'ARS',
      },
      approvedPaymentsCount,
      approvedPaymentsTotal,
      approvedPaymentsNetTotal,
      approvedPayments,
      recentPayments,
      marketplace: marketplaceAccount,
      unitCollectors,
      user: {
        nickname: primaryAccount.nickname,
        email: primaryAccount.email,
        collectorId: primaryAccount.collectorId,
        cuit: primaryAccount.cuit,
        isTestUser: Boolean(primaryAccount.isTestUser),
      },
      updatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('[MP Balance Error]:', error);
    return NextResponse.json(
      {
        success: false,
        connected: false,
        error: 'Error al consultar saldo en Mercado Pago',
        detail: error.message,
      },
      { status: 500 }
    );
  }
}
