import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import {
  getAdminDb,
  adminAwareGetDoc,
  adminAwareSetDoc,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

// POST /api/admin/wallet/adjust
// Carga de saldo prepago en efectivo/transferencia (con bonificación), devoluciones, ajustes o cancelación de deudas.
export async function POST(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const userId = String(body?.userId || '').trim();
    const action = String(body?.action || '').trim() as
      | 'credit_cash'
      | 'refund'
      | 'debit'
      | 'clear_debt';
    const rawAmount = Math.round(Number(body?.amountArs || 0));
    const bonusPct = Math.max(0, Number(body?.bonusPct || 0));
    const note = String(body?.note || '').trim().slice(0, 200);
    const paymentChannel = String(body?.paymentChannel || 'Efectivo').trim();
    const packName = String(body?.packName || '').trim();

    if (!userId) {
      return NextResponse.json({ error: 'userId es requerido.' }, { status: 400 });
    }
    if (!['credit_cash', 'refund', 'debit', 'clear_debt'].includes(action)) {
      return NextResponse.json({ error: 'Acción inválida.' }, { status: 400 });
    }
    if (action !== 'clear_debt' && (!rawAmount || rawAmount <= 0)) {
      return NextResponse.json({ error: 'Ingresá un importe mayor a 0.' }, { status: 400 });
    }

    const userSnap = await adminAwareGetDoc('users', userId, authRes.idToken);
    if (!userSnap.exists) {
      return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 });
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const txId = `adm_${now}`;
    let creditTotal = rawAmount;
    if (action === 'credit_cash' && bonusPct > 0) {
      creditTotal = Math.round(rawAmount * (1 + bonusPct / 100));
    }

    let nextWalletBalance = 0;
    let nextPendingDebt = 0;
    let deltaWallet = 0;
    let concept = '';

    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb.runTransaction(async (tx) => {
        const userRef = adminDb.collection('users').doc(userId);
        const snap = await tx.get(userRef);
        const u = snap.data() || {};
        const curWallet = Number(u.walletBalance || 0);
        const curDebt = Number(u.pendingDebtArs || 0);

        if (action === 'credit_cash') {
          deltaWallet = creditTotal;
          nextWalletBalance = Math.round(curWallet + creditTotal);
          nextPendingDebt = curDebt;
          concept = packName
            ? `Carga ${packName} (${paymentChannel})${note ? ` · ${note}` : ''}`
            : `Carga Prepaga ${paymentChannel} ($${rawAmount.toLocaleString('es-AR')} + ${bonusPct}% bono)${note ? ` · ${note}` : ''}`;
        } else if (action === 'refund') {
          deltaWallet = rawAmount;
          nextWalletBalance = Math.round(curWallet + rawAmount);
          nextPendingDebt = curDebt;
          concept = `Devolución / Reintegro a Billetera${note ? ` · ${note}` : ''}`;
        } else if (action === 'debit') {
          deltaWallet = -Math.min(curWallet, rawAmount);
          nextWalletBalance = Math.max(0, Math.round(curWallet - rawAmount));
          nextPendingDebt = curDebt;
          concept = `Débito Administrativo${note ? ` · ${note}` : ''}`;
        } else {
          // clear_debt
          const clearAmt = rawAmount > 0 ? Math.min(curDebt, rawAmount) : curDebt;
          deltaWallet = 0;
          nextWalletBalance = curWallet;
          nextPendingDebt = Math.max(0, Math.round(curDebt - clearAmt));
          concept = `Cancelación de deuda en ${paymentChannel} ($${clearAmt.toLocaleString('es-AR')})${note ? ` · ${note}` : ''}`;
        }

        tx.update(userRef, {
          walletBalance: nextWalletBalance,
          pendingDebtArs: nextPendingDebt,
          updatedAt: now,
        });

        tx.set(userRef.collection('wallet_transactions').doc(txId), {
          type: action,
          amount: deltaWallet,
          collectedAmountArs: action === 'credit_cash' ? rawAmount : 0,
          bonusPct: action === 'credit_cash' ? bonusPct : 0,
          balanceBefore: curWallet,
          balanceAfter: nextWalletBalance,
          debtBefore: curDebt,
          debtAfter: nextPendingDebt,
          paymentChannel,
          concept,
          actorEmail: authRes.user.email || authRes.user.uid,
          createdAt: now,
        });
      });
    } else {
      const u = userSnap.data() || {};
      const curWallet = Number(u.walletBalance || 0);
      const curDebt = Number(u.pendingDebtArs || 0);

      if (action === 'credit_cash') {
        deltaWallet = creditTotal;
        nextWalletBalance = Math.round(curWallet + creditTotal);
        nextPendingDebt = curDebt;
        concept = packName
          ? `Carga ${packName} (${paymentChannel})${note ? ` · ${note}` : ''}`
          : `Carga Prepaga ${paymentChannel} ($${rawAmount.toLocaleString('es-AR')} + ${bonusPct}% bono)${note ? ` · ${note}` : ''}`;
      } else if (action === 'refund') {
        deltaWallet = rawAmount;
        nextWalletBalance = Math.round(curWallet + rawAmount);
        nextPendingDebt = curDebt;
        concept = `Devolución / Reintegro a Billetera${note ? ` · ${note}` : ''}`;
      } else if (action === 'debit') {
        deltaWallet = -Math.min(curWallet, rawAmount);
        nextWalletBalance = Math.max(0, Math.round(curWallet - rawAmount));
        nextPendingDebt = curDebt;
        concept = `Débito Administrativo${note ? ` · ${note}` : ''}`;
      } else {
        const clearAmt = rawAmount > 0 ? Math.min(curDebt, rawAmount) : curDebt;
        deltaWallet = 0;
        nextWalletBalance = curWallet;
        nextPendingDebt = Math.max(0, Math.round(curDebt - clearAmt));
        concept = `Cancelación de deuda en ${paymentChannel} ($${clearAmt.toLocaleString('es-AR')})${note ? ` · ${note}` : ''}`;
      }

      await adminAwareUpdateDoc('users', userId, {
        walletBalance: nextWalletBalance,
        pendingDebtArs: nextPendingDebt,
        updatedAt: now,
      });

      await adminAwareSetDoc(
        `users/${userId}/wallet_transactions`,
        txId,
        {
          type: action,
          amount: deltaWallet,
          collectedAmountArs: action === 'credit_cash' ? rawAmount : 0,
          bonusPct: action === 'credit_cash' ? bonusPct : 0,
          balanceBefore: curWallet,
          balanceAfter: nextWalletBalance,
          debtBefore: curDebt,
          debtAfter: nextPendingDebt,
          paymentChannel,
          concept,
          actorEmail: authRes.user.email || authRes.user.uid,
          createdAt: now,
        },
        true
      ).catch(() => {});
    }

    if (action === 'credit_cash' || (action === 'clear_debt' && rawAmount > 0)) {
      await adminAwareSetDoc(
        'cash_movements',
        `w_adm_${txId}`,
        {
          branchId: '3',
          branchName: 'TravelCab Movilidad',
          businessUnit: 'TravelCab',
          autoSourceKey: 'travelcab',
          type: 'ingreso',
          concept,
          category:
            action === 'credit_cash'
              ? `Venta Pack Prepago (${paymentChannel})`
              : `Cobro Deuda Pasajero (${paymentChannel})`,
          description: `Usuario ${userId} · ${concept}`,
          amount: rawAmount,
          currency: 'ARS',
          source: 'admin_wallet_console',
          userId,
          actorEmail: authRes.user.email || '',
          date: nowIso,
          registeredAt: nowIso,
          timestamp: now,
        },
        true
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      userId,
      walletBalance: nextWalletBalance,
      pendingDebtArs: nextPendingDebt,
      deltaWallet,
      concept,
    });
  } catch (err: any) {
    console.error('[Admin Wallet Adjust Error]:', err);
    return NextResponse.json({ error: err.message || 'Error ajustando billetera' }, { status: 500 });
  }
}
