import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireAuth } from '@/lib/api-auth';
import { getAdminDb, adminAwareGetDoc, adminAwareSetDoc, adminAwareUpdateDoc } from '@/lib/firebase-admin';
import { getMpTokenForBusinessUnit } from '@/lib/mp-oauth';
import { DEFAULT_PREPAID_PACKS } from '@/lib/travelcab-pricing';
import type { PrepaidPack } from '@/types/logistics';

async function loadConfiguredPacks(): Promise<PrepaidPack[]> {
  const snap = await adminAwareGetDoc('system_config', 'travelcab_prepaid_packs').catch(() => null);
  const raw = snap?.exists ? snap.data()?.packs : null;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw;
  }
  return DEFAULT_PREPAID_PACKS;
}

// GET /api/wallet/topup -> Lista de Packs Prepagos activos o verificación inmediata post-MP (?verifyId=...&payment_id=...)
export async function GET(req: NextRequest) {
  try {
    const verifyId = (req.nextUrl.searchParams.get('verifyId') || '').trim();
    const paymentId = (
      req.nextUrl.searchParams.get('payment_id') ||
      req.nextUrl.searchParams.get('collection_id') ||
      ''
    ).trim();

    if (verifyId) {
      const authRes = await requireAuth(req);
      if (authRes.error) return authRes.error;
      const topupSnap = await adminAwareGetDoc('wallet_topups', verifyId, authRes.idToken).catch(() => null);
      if (!topupSnap?.exists || !topupSnap.data()) {
        return NextResponse.json({ error: 'Recarga no encontrada.' }, { status: 404 });
      }
      const topupData = topupSnap.data();
      if (topupData.userId !== authRes.user.uid && !authRes.user.isAdmin) {
        return NextResponse.json({ error: 'No autorizado.' }, { status: 403 });
      }
      if (topupData.status === 'credited') {
        return NextResponse.json({ success: true, credited: true, creditArs: topupData.creditArs });
      }
      if (!paymentId) {
        return NextResponse.json({ success: true, credited: false, status: topupData.status || 'pending' });
      }

      const platformToken = getMpTokenForBusinessUnit('travelcab');
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Bearer ${platformToken}` },
      }).catch(() => null);
      if (!mpRes || !mpRes.ok) {
        return NextResponse.json({ success: true, credited: false, status: 'pending' });
      }
      const mpPay = await mpRes.json().catch(() => null);
      const mpStatus = String(mpPay?.status || '').toLowerCase();
      const mpExtRef = String(mpPay?.external_reference || '').trim();
      const paidAmt = Number(mpPay?.transaction_amount || 0);
      const expectedPrice = Number(topupData.priceArs || 0);

      if (mpStatus === 'approved' && mpExtRef === `WPACK-${verifyId}` && paidAmt >= expectedPrice * 0.99) {
        const creditArs = Math.round(Number(topupData.creditArs || expectedPrice));
        const now = Date.now();
        const adminDb = getAdminDb();
        if (adminDb) {
          await adminDb.runTransaction(async (tx) => {
            const tRef = adminDb.collection('wallet_topups').doc(verifyId);
            const uRef = adminDb.collection('users').doc(topupData.userId);
            const [latestT, latestU] = await Promise.all([tx.get(tRef), tx.get(uRef)]);
            if (latestT.data()?.status === 'credited') return;
            const curBal = Number(latestU.data()?.walletBalance || 0);
            const nextBal = Math.round(curBal + creditArs);
            tx.set(uRef, { walletBalance: nextBal, updatedAt: now }, { merge: true });
            tx.update(tRef, { status: 'credited', mpPaymentId: paymentId, creditedAt: now });
            tx.set(uRef.collection('wallet_transactions').doc(`topup_${verifyId}`), {
              type: 'mp_pack_topup',
              amount: creditArs,
              paidArs: expectedPrice,
              bonusPct: Number(topupData.bonusPct || 0),
              balanceBefore: curBal,
              balanceAfter: nextBal,
              mpPaymentId: paymentId,
              concept: `Carga ${topupData.packName || 'Pack TravelCab'} (+${Number(topupData.bonusPct || 0)}% bono)`,
              createdAt: now,
            });
          });
        } else {
          const uSnap = await adminAwareGetDoc('users', topupData.userId).catch(() => null);
          const curBal = Number(uSnap?.data()?.walletBalance || 0);
          await adminAwareSetDoc('users', topupData.userId, { walletBalance: Math.round(curBal + creditArs), updatedAt: now }, true);
          await adminAwareUpdateDoc('wallet_topups', verifyId, { status: 'credited', mpPaymentId: paymentId, creditedAt: now });
        }
        return NextResponse.json({ success: true, credited: true, creditArs });
      }
      return NextResponse.json({ success: true, credited: false, status: mpStatus || 'pending' });
    }

    const packs = (await loadConfiguredPacks())
      .filter((p) => p && p.active !== false)
      .sort((a, b) => Number(a.order || 99) - Number(b.order || 99));
    return NextResponse.json({ success: true, packs });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Error cargando packs' }, { status: 500 });
  }
}

// POST /api/wallet/topup -> Inicia compra de Pack Prepago por Mercado Pago
export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  try {
    const body = await req.json().catch(() => ({}));
    const packId = String(body?.packId || '').trim();
    if (!packId) {
      return NextResponse.json({ error: 'packId es requerido.' }, { status: 400 });
    }

    const packs = await loadConfiguredPacks();
    const pack = packs.find((p) => p.id === packId && p.active !== false);
    if (!pack) {
      return NextResponse.json({ error: 'Pack prepago no encontrado o inactivo.' }, { status: 404 });
    }

    const priceArs = Math.round(Number(pack.priceArs || 0));
    const bonusPct = Math.max(0, Number(pack.bonusPct || 0));
    const creditArs = Math.round(Number(pack.creditArs || priceArs * (1 + bonusPct / 100)));
    if (priceArs < 100 || creditArs < priceArs) {
      return NextResponse.json({ error: 'Configuración de pack inválida.' }, { status: 400 });
    }

    const platformToken = getMpTokenForBusinessUnit('travelcab');
    if (!platformToken || platformToken.includes('TU_ACCESS_TOKEN')) {
      return NextResponse.json(
        { error: 'Pasarela Mercado Pago no configurada en el servidor.' },
        { status: 503 }
      );
    }

    const topupId = `wpack_${Date.now()}_${authRes.user.uid.slice(0, 6)}`;
    const now = Date.now();
    await adminAwareSetDoc(
      'wallet_topups',
      topupId,
      {
        id: topupId,
        userId: authRes.user.uid,
        userEmail: authRes.user.email || '',
        packId: pack.id,
        packName: pack.name,
        priceArs,
        bonusPct,
        creditArs,
        status: 'pending',
        createdAt: now,
      },
      true,
      authRes.idToken
    );

    const externalRef = `WPACK-${topupId}`;
    const baseOrigin = 'https://www.travelapp.ar';
    const mpPayload = {
      items: [
        {
          id: externalRef,
          title: `${pack.name} (Acredita $${creditArs.toLocaleString('es-AR')} ARS)`,
          description: pack.description || 'Carga de Billetera TravelCab con bonificación',
          unit_price: priceArs,
          quantity: 1,
          currency_id: 'ARS',
          category_id: 'services',
        },
      ],
      payer: {
        email: authRes.user.email || 'pagos@travelapp.ar',
      },
      back_urls: {
        success: `${baseOrigin}/mi-perfil?topup=success&id=${encodeURIComponent(topupId)}`,
        pending: `${baseOrigin}/mi-perfil?topup=pending&id=${encodeURIComponent(topupId)}`,
        failure: `${baseOrigin}/mi-perfil?topup=failure&id=${encodeURIComponent(topupId)}`,
      },
      auto_return: 'approved',
      binary_mode: true,
      payment_methods: {
        excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
      },
      external_reference: externalRef,
      notification_url: `${baseOrigin}/api/webhooks/mercadopago`,
      statement_descriptor: 'TRAVELCAB',
      metadata: {
        business_unit: 'travelcab_wallet',
        topup_id: topupId,
        user_id: authRes.user.uid,
        credit_ars: creditArs,
      },
    };

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': crypto.randomUUID(),
        Authorization: `Bearer ${platformToken}`,
      },
      body: JSON.stringify(mpPayload),
    });

    if (!mpRes.ok) {
      const errTxt = await mpRes.text().catch(() => '');
      console.error('[Wallet Topup MP Error]:', errTxt);
      return NextResponse.json(
        { error: 'No se pudo generar el pago en Mercado Pago.' },
        { status: mpRes.status }
      );
    }

    const mpData = await mpRes.json();
    await adminAwareUpdateDoc(
      'wallet_topups',
      topupId,
      { mpPreferenceId: mpData.id, mpCheckoutUrl: mpData.init_point },
      authRes.idToken
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      topupId,
      packName: pack.name,
      priceArs,
      creditArs,
      initPoint: mpData.init_point,
    });
  } catch (err: any) {
    console.error('[Wallet Topup Error]:', err);
    return NextResponse.json({ error: err.message || 'Error interno' }, { status: 500 });
  }
}
