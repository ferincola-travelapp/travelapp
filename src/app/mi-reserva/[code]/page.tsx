import React from 'react';
import { PublicReservationTracker } from '@/components/experiences/PublicReservationTracker';

export default async function MiReservaDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string; token?: string; p4?: string }>;
}) {
  const { code } = await params;
  const sp = await searchParams;

  return (
    <PublicReservationTracker
      code={decodeURIComponent(code || '').toUpperCase()}
      initialToken={sp.t || sp.token || ''}
      initialPhoneLast4={sp.p4 || ''}
    />
  );
}
