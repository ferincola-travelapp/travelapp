import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { adminAwareGetDocs } from '@/lib/firebase-admin';

// GET /api/mercadopago/balance
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const accessToken = process.env.MP_ACCESS_TOKEN;

    if (!accessToken || accessToken.includes('TU_ACCESS_TOKEN')) {
      return NextResponse.json({
        success: true,
        isSimulated: true,
        balance: {
          total_amount: 0,
          available_balance: 0,
          unavailable_balance: 0,
          currency_id: 'ARS',
        },
        user: {
          nickname: 'TRAVELAPP S.A.S.',
          email: 'fernando@travelapp.ar',
          collectorId: '3469091946',
        },
        updatedAt: new Date().toISOString(),
      });
    }

    let userData: any = null;
    try {
      const userRes = await fetch('https://api.mercadopago.com/users/me', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      });
      if (userRes.ok) userData = await userRes.json();
    } catch (err) {
      console.warn('[MP Balance API] Error al obtener /users/me:', err);
    }

    let apiApprovedTotal = 0;
    try {
      const paymentsRes = await fetch(
        'https://api.mercadopago.com/v1/payments/search?status=approved&limit=100',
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
        if (Array.isArray(paymentsData.results)) {
          apiApprovedTotal = paymentsData.results.reduce(
            (sum: number, p: any) => sum + Number(p.transaction_amount || 0),
            0
          );
        }
      }
    } catch (err) {
      console.warn('[MP Balance API] Error al buscar pagos:', err);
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

    const realTotalBalance = apiApprovedTotal > 0 ? apiApprovedTotal : dbLedgerTotal;

    return NextResponse.json({
      success: true,
      isReal: true,
      balance: {
        total_amount: Number(realTotalBalance),
        available_balance: Number(realTotalBalance),
        unavailable_balance: 0,
        currency_id: 'ARS',
      },
      user: {
        nickname: userData?.company?.corporate_name || userData?.nickname || 'TRAVELAPP S.A.S.',
        email: userData?.email || 'fernando@travelapp.ar',
        collectorId: userData?.id ? String(userData.id) : '3469091946',
        cuit: userData?.company?.identification || userData?.identification?.number || '30719220343',
        isTestUser: String(userData?.nickname || '').startsWith('TESTUSER'),
      },
      updatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('[MP Balance Error]:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Error al consultar saldo en Mercado Pago',
        detail: error.message,
      },
      { status: 500 }
    );
  }
}
