import { NextRequest, NextResponse } from 'next/server';
import {
  adminAwareAddDoc,
  adminAwareGetDocs,
  adminAwareUpdateDoc,
} from '@/lib/firebase-admin';

// POST /api/hr/supervisor-onboarding
// Registra una solicitud básica de alta de Supervisor desde /descargas/supervisores
// y la deja visible en RRHH (SupervisorsTab) en estado "Pendiente" para su habilitación.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const fullName = String(body?.fullName || '').trim();
    const cleanEmail = String(body?.email || '').trim().toLowerCase();
    const phone = String(body?.phone || '').trim();
    const address = String(body?.address || '').trim();

    if (fullName.length < 3) {
      return NextResponse.json(
        { ok: false, error: 'Ingresá tu nombre y apellido completo (mínimo 3 caracteres).' },
        { status: 400 }
      );
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return NextResponse.json(
        { ok: false, error: 'Ingresá un correo electrónico válido.' },
        { status: 400 }
      );
    }
    if (phone.replace(/\D/g, '').length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Ingresá un número de teléfono o WhatsApp válido.' },
        { status: 400 }
      );
    }
    if (address.length < 4) {
      return NextResponse.json(
        { ok: false, error: 'Ingresá tu domicilio completo.' },
        { status: 400 }
      );
    }

    const parts = fullName.split(/\s+/).filter(Boolean);
    const firstName = parts[0] || fullName;
    const lastName = parts.slice(1).join(' ');

    const existingSnap = await adminAwareGetDocs('supervisors', {
      where: [['email', '==', cleanEmail]],
      limit: 1,
    }).catch(() => ({ empty: true, docs: [] as Array<{ id: string; data: () => any }> }));

    const now = Date.now();

    if (!existingSnap.empty) {
      const existingDoc = existingSnap.docs[0];
      const existingData = existingDoc.data() || {};
      const existingStatus = String(existingData.status || '');
      const existingCode = existingData.referralCode || existingData.supervisorCode || '';

      if (
        (existingStatus === 'active' || existingStatus === 'Activo') &&
        existingData.isApproved !== false
      ) {
        return NextResponse.json({
          ok: true,
          alreadyActive: true,
          id: existingDoc.id,
          referralCode: existingCode,
          status: existingStatus,
          message: 'Tu correo ya se encuentra habilitado como Supervisor en TravelApp.',
        });
      }

      await adminAwareUpdateDoc('supervisors', existingDoc.id, {
        firstName,
        lastName,
        fullName,
        name: fullName,
        phone,
        address,
        status: 'Pendiente',
        isApproved: false,
        source: 'landing_descargas_supervisores',
        updatedAt: now,
      });

      return NextResponse.json({
        ok: true,
        updated: true,
        id: existingDoc.id,
        referralCode: existingCode,
        status: 'Pendiente',
        message: 'Actualizamos tu solicitud en RRHH. Queda pendiente de habilitación.',
      });
    }

    const prefix =
      (lastName || firstName).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'SUP';
    const code = `SUP-${prefix}-${Math.floor(100 + Math.random() * 900)}`;

    const created = await adminAwareAddDoc('supervisors', {
      firstName,
      lastName,
      fullName,
      name: fullName,
      email: cleanEmail,
      phone,
      address,
      isDriver: false,
      commissionRate: 5,
      referralCode: code,
      supervisorCode: code,
      role: 'supervisor',
      status: 'Pendiente',
      isApproved: false,
      source: 'landing_descargas_supervisores',
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(
      {
        ok: true,
        id: created.id,
        referralCode: code,
        status: 'Pendiente',
        message: 'Solicitud recibida por RRHH. Quedó pendiente de habilitación.',
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[supervisor-onboarding] Error:', err);
    return NextResponse.json(
      { ok: false, error: 'No se pudo registrar la solicitud. Intentá nuevamente.' },
      { status: 500 }
    );
  }
}
