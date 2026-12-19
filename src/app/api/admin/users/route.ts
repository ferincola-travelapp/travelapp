import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { adminAwareGetDocs, getAdminApp } from '@/lib/firebase-admin';

export interface NormalizedRegisteredUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  dni: string;
  role: string;
  isAdmin: boolean;
  walletBalance: number;
  pendingDebtArs: number;
  rewardsPoints: number;
  photoURL: string;
  businessUnit: string;
  createdAtMs: number;
  lastLoginAtMs: number;
  providers: string[];
  disabled: boolean;
  hasFirestoreProfile: boolean;
  hasAuthAccount: boolean;
}

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val?.toMillis === 'function') {
    const ms = val.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof val === 'object' && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  if (typeof val === 'object' && typeof val._seconds === 'number') {
    return val._seconds * 1000;
  }
  const str = String(val).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) ? n : 0;
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? 0 : parsed;
}

// GET /api/admin/users
// Lista usuarios registrados fusionando Firestore `users` y Firebase Auth (excluyendo anónimos).
export async function GET(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  try {
    const usersSnap = await adminAwareGetDocs('users', { limit: 500 }, authRes.idToken);
    const mergedMap = new Map<string, NormalizedRegisteredUser>();

    for (const d of usersSnap.docs) {
      const u = d.data() || {};
      const uid = d.id;
      const role = String(u.role || u.rol || (u.isAdmin ? 'admin' : 'passenger')).trim() || 'passenger';
      const isAdmin = Boolean(
        u.isAdmin === true ||
          u.is_owner === true ||
          ['admin', 'super_admin', 'superadmin', 'admin_global'].includes(role.toLowerCase())
      );

      mergedMap.set(uid, {
        uid,
        name: String(
          u.customerName || u.displayName || u.name || u.nombre_completo || ''
        ).trim(),
        email: String(u.email || '').trim(),
        phone: String(u.phoneNumber || u.phone || u.whatsapp || '').trim(),
        dni: String(u.document?.number || u.documentNumber || u.dni || '').trim(),
        role,
        isAdmin,
        walletBalance: Number(u.walletBalance || 0),
        pendingDebtArs: Number(u.pendingDebtArs || 0),
        rewardsPoints: Number(u.rewardsPoints || u.loyaltyPoints || u.puntos_rewards || 0),
        photoURL: String(u.photoURL || u.photoUrl || '').trim(),
        businessUnit: String(u.businessUnit || 'TravelApp').trim() || 'TravelApp',
        createdAtMs: toMs(u.createdAt || u.created_at || u.updatedAt),
        lastLoginAtMs: toMs(u.lastLoginAt || u.pushUpdatedAt || u.updatedAt),
        providers: Array.isArray(u.providers) ? u.providers.map(String) : [],
        disabled: Boolean(u.disabled === true),
        hasFirestoreProfile: true,
        hasAuthAccount: false,
      });
    }

    let authMerged = false;
    const adminApp = getAdminApp();
    if (adminApp) {
      try {
        const projectId =
          adminApp.options.projectId ||
          process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
          process.env.GOOGLE_CLOUD_PROJECT;
        const credential = adminApp.options.credential;
        if (projectId && credential && typeof credential.getAccessToken === 'function') {
          const { access_token: accessToken } = await credential.getAccessToken();
          if (accessToken) {
            let pageToken: string | undefined;
            do {
              const url = new URL(
                `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
                  projectId
                )}/accounts:batchGet`
              );
              url.searchParams.set('maxResults', '1000');
              if (pageToken) {
                url.searchParams.set('nextPageToken', pageToken);
              }
              const listRes = await fetch(url.toString(), {
                method: 'GET',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                },
                cache: 'no-store',
              });
              if (!listRes.ok) {
                const errText = await listRes.text().catch(() => '');
                throw new Error(`Identity Toolkit batchGet failed (${listRes.status}): ${errText}`);
              }
              const batch = await listRes.json();
              const authUsers: any[] = Array.isArray(batch?.users) ? batch.users : [];
              for (const au of authUsers) {
                const providerInfo: any[] = Array.isArray(au.providerUserInfo)
                  ? au.providerUserInfo
                  : [];
                const isAnon =
                  !au.email && !au.phoneNumber && providerInfo.length === 0;
                if (isAnon || !au.localId) continue;

                const authCreatedMs = toMs(au.createdAt);
                const authLastSignInMs = toMs(au.lastLoginAt);
                const authProviders = providerInfo
                  .map((p) => String(p?.providerId || '').trim())
                  .filter(Boolean);

                const existing = mergedMap.get(au.localId);
                if (existing) {
                  mergedMap.set(au.localId, {
                    ...existing,
                    name: existing.name || String(au.displayName || '').trim(),
                    email: existing.email || String(au.email || '').trim(),
                    phone: existing.phone || String(au.phoneNumber || '').trim(),
                    photoURL: existing.photoURL || String(au.photoUrl || '').trim(),
                    createdAtMs: authCreatedMs || existing.createdAtMs,
                    lastLoginAtMs: Math.max(authLastSignInMs, existing.lastLoginAtMs),
                    providers:
                      authProviders.length > 0 ? authProviders : existing.providers,
                    disabled: Boolean(au.disabled || existing.disabled),
                    hasAuthAccount: true,
                  });
                } else {
                  mergedMap.set(au.localId, {
                    uid: au.localId,
                    name: String(au.displayName || '').trim(),
                    email: String(au.email || '').trim(),
                    phone: String(au.phoneNumber || '').trim(),
                    dni: '',
                    role: 'passenger',
                    isAdmin: false,
                    walletBalance: 0,
                    pendingDebtArs: 0,
                    rewardsPoints: 0,
                    photoURL: String(au.photoUrl || '').trim(),
                    businessUnit: 'TravelApp',
                    createdAtMs: authCreatedMs,
                    lastLoginAtMs: authLastSignInMs,
                    providers: authProviders,
                    disabled: Boolean(au.disabled),
                    hasFirestoreProfile: false,
                    hasAuthAccount: true,
                  });
                }
              }
              pageToken = batch?.nextPageToken || undefined;
            } while (pageToken);
            authMerged = true;
          }
        }
      } catch (authErr) {
        console.warn('[Admin Users API] Could not list Firebase Auth users:', authErr);
      }
    }

    const users = Array.from(mergedMap.values())
      .map((u) => ({
        ...u,
        name: u.name || 'Sin nombre',
      }))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

    return NextResponse.json({
      success: true,
      users,
      meta: {
        total: users.length,
        authMerged,
      },
    });
  } catch (err: any) {
    console.error('[Admin Users API Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Error consultando usuarios registrados' },
      { status: 500 }
    );
  }
}
