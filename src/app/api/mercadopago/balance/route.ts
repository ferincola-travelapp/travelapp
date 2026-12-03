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

    if (!primaryAccount.configured) {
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

    if (primaryAccount.collectorId) {
      try {
        const balRes = await fetch(
          `https://api.mercadopago.com/users/${primaryAccount.collectorId}/mercadopago_account/balance`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'application/json',
            },
            cache: 'no-store',
          }
        );
        if (balRes.ok) {
          const balData = await balRes.json();
          if (
            typeof balData?.available_balance === 'number' ||
            typeof balData?.total_amount === 'number'
          ) {
            availableBalance = Number(balData.available_balance ?? balData.total_amount ?? 0);
            unavailableBalance = Number(balData.unavailable_balance ?? 0);
            totalAmount = Number(
              balData.total_amount ?? availableBalance + unavailableBalance
            );
            balanceSource = 'mp_account_balance';
          }
        }
      } catch (err) {
        console.warn('[MP Balance API] Error al consultar account/balance:', err);
      }
    }

    let approvedPaymentsCount = 0;
    let approvedPaymentsTotal = 0;
    let recentPayments: Array<{
      id: string;
      date_approved: string | null;
      transaction_amount: number;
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
        approvedPaymentsTotal = results.reduce(
          (sum: number, p: any) => sum + Number(p.transaction_amount || 0),
          0
        );
        recentPayments = results.slice(0, 5).map((p: any) => ({
          id: String(p.id),
          date_approved: p.date_approved || p.date_created || null,
          transaction_amount: Number(p.transaction_amount || 0),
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
      if (approvedPaymentsTotal > 0) {
        balanceSource = 'mp_approved_payments';
        totalAmount = approvedPaymentsTotal;
        availableBalance = approvedPaymentsTotal;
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
      recentPayments,
      marketplace: marketplaceAccount,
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
