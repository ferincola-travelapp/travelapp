import { NextResponse } from 'next/server';

// POST /api/checkout/process-debit
// Desactivado: los cobros de TravelCab usan Checkout Pro oficial (/api/checkout/preference)
// con verificación criptográfica de webhook y Split OAuth 1:1.
export async function POST() {
  return NextResponse.json(
    {
      error: 'Endpoint retirado. Utilizá /api/checkout/preference (Mercado Pago Checkout Pro oficial).',
    },
    { status: 410 }
  );
}
