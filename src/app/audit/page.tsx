'use client';

import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Layers,
  Wallet,
  BookOpen,
  AlarmClock,
  Building2,
  KeyRound,
  BarChart2,
  CalendarDays,
  TrendingUp,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { MinimalModuleShell, MinimalNavItem } from '@/components/layout/MinimalModuleShell';
import { ForexRevenueChart } from '@/components/audit/ForexRevenueChart';
import { CashBoxTab } from '@/components/audit/CashBoxTab';
import { PaymentOrdersTab } from '@/components/audit/PaymentOrdersTab';
import { EcosystemTreasuryTab } from '@/components/audit/EcosystemTreasuryTab';
import { BudgetsAndCostsTab } from '@/components/audit/BudgetsAndCostsTab';
import {
  RealLedgerTab,
  RealScheduleTab,
  RealDirectoryTab,
  RealProfitabilityTab,
} from '@/components/audit/RealAuditTabs';
import { useEcosystemFinance } from '@/hooks/useEcosystemFinance';

type AuditTabKey =
  | 'treasury'
  | 'budgets_costs'
  | 'ledger'
  | 'cashbox'
  | 'flow'
  | 'orders'
  | 'profit'
  | 'schedule'
  | 'directory'
  | 'agenda';

const NAV_ITEMS: MinimalNavItem[] = [
  { key: 'treasury', label: 'Tesorería & Unidades', icon: Landmark },
  { key: 'budgets_costs', label: 'Costos y Presupuestos', icon: Layers },
  { key: 'ledger', label: 'Libro Mayor', icon: BookOpen },
  { key: 'cashbox', label: 'Caja Diaria', icon: Wallet },
  { key: 'flow', label: 'Curva de Ingresos', icon: TrendingUp },
  { key: 'orders', label: 'Órdenes de Pago', icon: KeyRound },
  { key: 'profit', label: 'Rentabilidad', icon: BarChart2 },
  { key: 'schedule', label: 'Vencimientos', icon: AlarmClock },
  { key: 'directory', label: 'Directorio', icon: Building2 },
  { key: 'agenda', label: 'Agenda de Vencimientos', icon: CalendarDays },
];

export default function AdministracionPage() {
  const [activeKey, setActiveKey] = useState<AuditTabKey>('treasury');
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [trips, setTrips] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);

  const {
    majorAccounts,
    costCenters,
    costItems,
    bankAccounts,
    transactions,
    mpData,
    treasury,
    refreshMp,
  } = useEcosystemFinance();

  useEffect(() => {
    const unsubBranches = onSnapshot(
      collection(db, 'branches'),
      (snap) => {
        setBranches(snap.docs.map((d) => ({ id: d.id, name: d.data().name || 'Sucursal' })));
      },
      () => {}
    );
    const unsubTrips = onSnapshot(
      collection(db, 'trips'),
      (snap) => {
        setTrips(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubRes = onSnapshot(
      collection(db, 'experience_reservations'),
      (snap) => {
        setReservations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubBranches();
      unsubTrips();
      unsubRes();
    };
  }, []);

  return (
    <MinimalModuleShell
      moduleTitle="Administración"
      navItems={NAV_ITEMS}
      activeKey={activeKey}
      onSelectKey={(k) => setActiveKey(k as AuditTabKey)}
    >
      {activeKey === 'treasury' && (
        <EcosystemTreasuryTab
          majorAccounts={majorAccounts}
          bankAccounts={bankAccounts}
          mpData={mpData}
          treasury={treasury}
          branches={branches}
          onRefreshMp={refreshMp}
          onGoToBudgetsAndCosts={() => setActiveKey('budgets_costs')}
        />
      )}

      {activeKey === 'budgets_costs' && (
        <BudgetsAndCostsTab
          majorAccounts={majorAccounts}
          costItems={costItems}
          bankAccounts={bankAccounts}
          treasury={treasury}
          branches={branches}
        />
      )}

      {activeKey === 'flow' && (
        <ForexRevenueChart
          trips={trips}
          reservations={reservations}
          transactions={transactions}
        />
      )}

      {activeKey === 'cashbox' && (
        <CashBoxTab
          branches={branches}
          majorAccounts={majorAccounts}
          costCenters={costCenters}
        />
      )}

      {activeKey === 'ledger' && (
        <RealLedgerTab
          transactions={transactions}
          branches={branches}
          majorAccounts={majorAccounts}
          costCenters={costCenters}
        />
      )}

      {activeKey === 'schedule' && <RealScheduleTab branches={branches} />}
      {activeKey === 'directory' && <RealDirectoryTab />}

      {activeKey === 'orders' && (
        <PaymentOrdersTab
          branches={branches}
          majorAccounts={majorAccounts}
          costCenters={costCenters}
          bankAccounts={bankAccounts}
        />
      )}

      {activeKey === 'profit' && (
        <RealProfitabilityTab
          transactions={transactions}
          majorAccounts={majorAccounts}
        />
      )}

      {activeKey === 'agenda' && <RealScheduleTab branches={branches} isAgendaView />}
    </MinimalModuleShell>
  );
}
