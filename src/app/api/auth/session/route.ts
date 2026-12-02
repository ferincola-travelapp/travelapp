import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-auth';
import {
  SESSION_COOKIE_NAME,
  STAFF_ROLES,
  signSessionCookie,
} from '@/lib/session-cookie';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 días

export async function POST(req: NextRequest) {
  const authRes = await requireAuth(req);
  if (authRes.error) return authRes.error;

  const { user } = authRes;
  const isStaff = user.isAdmin || user.isSupervisor || STAFF_ROLES.has(user.role);
  const effectiveRole = user.isAdmin
    ? user.role === 'super_admin'
      ? 'super_admin'
      : user.role === 'operator'
      ? 'operator'
      : 'admin'
    : user.isSupervisor
    ? 'supervisor'
    : 'passenger';

  const res = NextResponse.json({
    ok: true,
    isStaff,
    role: effectiveRole,
  });

  if (isStaff) {
    const token = signSessionCookie({
      uid: user.uid,
      email: user.email || '',
      role: effectiveRole,
      exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  } else {
    res.cookies.set(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }

  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
