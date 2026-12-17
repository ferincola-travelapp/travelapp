import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { adminAwareGetDocs } from '@/lib/firebase-admin';

// GET /api/admin/wallet/users?q=...&userId=...
// Lista pasajeros para gestionar saldos prepagos, devoluciones y deudas desde el Dashboard.
export async function GET(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  try {
    const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    const userId = (req.nextUrl.searchParams.get('userId') || '').trim();

    if (userId) {
      const txSnap = await adminAwareGetDocs(
        `users/${userId}/wallet_transactions`,
        { limit: 30 },
        authRes.idToken
      ).catch(() => null);

      const transactions = (txSnap?.docs || [])
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

      return NextResponse.json({ success: true, transactions });
    }

    const usersSnap = await adminAwareGetDocs('users', { limit: 120 }, authRes.idToken);
    const list = usersSnap.docs
      .map((d) => {
        const u = d.data() || {};
        return {
          id: d.id,
          customerName: u.customerName || u.name || u.displayName || 'Sin nombre',
          email: u.email || '',
          phone: u.phoneNumber || u.phone || '',
          dni: u.document?.number || u.dni || '',
          walletBalance: Number(u.walletBalance || 0),
          pendingDebtArs: Number(u.pendingDebtArs || 0),
          rewardsPoints: Number(u.rewardsPoints || 0),
          gender: u.gender || '',
          dob: u.dob || '',
        };
      })
      .filter((u) => {
        if (!q) return true;
        return (
          u.customerName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          u.dni.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.walletBalance + b.pendingDebtArs) - (a.walletBalance + a.pendingDebtArs))
      .slice(0, 50);

    return NextResponse.json({ success: true, users: list });
  } catch (err: any) {
    console.error('[Admin Wallet Users Error]:', err);
    return NextResponse.json({ error: err.message || 'Error consultando usuarios' }, { status: 500 });
  }
}
