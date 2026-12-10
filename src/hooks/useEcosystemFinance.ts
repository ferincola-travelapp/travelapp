'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import {
  MajorAccount,
  CostCenter,
  EcosystemCostItem,
  CollectorAccount,
  MpBalanceSummary,
  MpReconciliationConfig,
  computeEcosystemTreasury,
} from '@/lib/ecosystem-finance';

const INITIAL_MP_STATE: MpBalanceSummary = {
  loaded: false,
  loading: false,
  connected: false,
  available: 0,
  unavailable: 0,
  total: 0,
};

export function useEcosystemFinance() {
  const { user } = useAuth();
  const [majorAccounts, setMajorAccounts] = useState<MajorAccount[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [costItems, setCostItems] = useState<EcosystemCostItem[]>([]);
  const [bankAccounts, setBankAccounts] = useState<CollectorAccount[]>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, any>>>([]);
  const [cashMovements, setCashMovements] = useState<Array<Record<string, any>>>([]);
  const [mpData, setMpData] = useState<MpBalanceSummary>(INITIAL_MP_STATE);
  const [mpReconciliation, setMpReconciliation] = useState<MpReconciliationConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMp = useCallback(async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;
    setMpData((prev) => ({ ...prev, loading: true, error: undefined }));
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/mercadopago/balance', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMpData({
          loaded: true,
          loading: false,
          connected: Boolean(data?.connected),
          available: Number(data?.balance?.available_balance || 0),
          unavailable: Number(data?.balance?.unavailable_balance || 0),
          total: Number(data?.balance?.total_amount || 0),
          environment: data?.environment,
          balanceSource: data?.balanceSource,
          nickname: data?.user?.nickname,
          collectorId: data?.user?.collectorId,
          cuit: data?.user?.cuit,
          isTestUser: Boolean(data?.user?.isTestUser),
          approvedPaymentsCount: Number(data?.approvedPaymentsCount || 0),
          approvedPaymentsNetTotal: Number(data?.approvedPaymentsNetTotal || 0),
          approvedPayments: Array.isArray(data?.approvedPayments) ? data.approvedPayments : [],
          recentPayments: Array.isArray(data?.recentPayments) ? data.recentPayments : [],
          marketplace: data?.marketplace,
          unitCollectors: Array.isArray(data?.unitCollectors) ? data.unitCollectors : [],
          error: data?.error,
          updatedAt: data?.updatedAt,
        });
      } else {
        setMpData((prev) => ({
          ...prev,
          loaded: true,
          loading: false,
          connected: false,
          error: `HTTP ${res.status}`,
        }));
      }
    } catch {
      setMpData((prev) => ({
        ...prev,
        loaded: true,
        loading: false,
        connected: false,
        error: 'Sin conexión a API Mercado Pago',
      }));
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const ready = {
      majors: false,
      centers: false,
      costs: false,
      banks: false,
      tx: false,
      cm: false,
    };

    const checkDone = () => {
      if (Object.values(ready).every(Boolean)) {
        setLoading(false);
      }
    };

    const unsubMajors = onSnapshot(
      collection(db, 'major_accounts'),
      (snap) => {
        const list: MajorAccount[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || 'Unidad'),
            code: String(data.code || ''),
            description: data.description ? String(data.description) : '',
            color: String(data.color || '#0a2a5b'),
            currency: data.currency === 'USD' ? 'USD' : 'ARS',
            openingBalance: Number(data.openingBalance || 0),
            autoSourceKeys: Array.isArray(data.autoSourceKeys) ? data.autoSourceKeys : [],
            linkedCollectorAccountId: String(data.linkedCollectorAccountId || 'mp_primary'),
            status: data.status === 'archived' ? 'archived' : 'active',
            createdAt: Number(data.createdAt || 0),
            updatedAt: Number(data.updatedAt || data.createdAt || 0),
            createdBy: data.createdBy ? String(data.createdBy) : undefined,
          };
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        setMajorAccounts(list);
        ready.majors = true;
        checkDone();
      },
      () => {
        ready.majors = true;
        checkDone();
      }
    );

    const unsubCenters = onSnapshot(
      collection(db, 'cost_centers'),
      (snap) => {
        const list: CostCenter[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            majorAccountId: String(data.majorAccountId || ''),
            name: String(data.name || 'Centro de Costo'),
            code: data.code ? String(data.code) : '',
            periodLabel: data.periodLabel ? String(data.periodLabel) : '',
            allocatedAmount: Number(data.allocatedAmount || 0),
            status: data.status === 'archived' ? 'archived' : 'active',
            createdAt: Number(data.createdAt || 0),
            updatedAt: Number(data.updatedAt || data.createdAt || 0),
            createdBy: data.createdBy ? String(data.createdBy) : undefined,
          };
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        setCostCenters(list);
        ready.centers = true;
        checkDone();
      },
      () => {
        ready.centers = true;
        checkDone();
      }
    );

    const unsubCosts = onSnapshot(
      collection(db, 'ecosystem_costs'),
      (snap) => {
        const list: EcosystemCostItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            concept: String(data.concept || ''),
            costType: data.costType === 'variable' ? 'variable' : 'fijo',
            category: String(data.category || 'Operativo'),
            majorAccountId: String(data.majorAccountId || ''),
            costCenterId: data.costCenterId ? String(data.costCenterId) : undefined,
            fundingAccountId: data.fundingAccountId ? String(data.fundingAccountId) : undefined,
            amount: Number(data.amount || 0),
            frequency:
              data.frequency === 'quincenal' ||
              data.frequency === 'semanal' ||
              data.frequency === 'anual' ||
              data.frequency === 'unico'
                ? data.frequency
                : 'mensual',
            dueDay: data.dueDay !== undefined ? Number(data.dueDay) : undefined,
            isTemporary: Boolean(data.isTemporary),
            remainingInstallments:
              data.remainingInstallments !== undefined
                ? Number(data.remainingInstallments)
                : undefined,
            lastPaidAt: data.lastPaidAt ? Number(data.lastPaidAt) : undefined,
            status:
              data.status === 'paused' || data.status === 'completed'
                ? data.status
                : 'active',
            createdAt: Number(data.createdAt || 0),
          };
        });
        list.sort((a, b) => b.createdAt - a.createdAt);
        setCostItems(list);
        ready.costs = true;
        checkDone();
      },
      () => {
        ready.costs = true;
        checkDone();
      }
    );

    const unsubBanks = onSnapshot(
      collection(db, 'bank_accounts'),
      (snap) => {
        setBankAccounts(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              bank: String(data.bank || ''),
              cbu: String(data.cbu || ''),
              balance: Number(data.balance || 0),
              currency: data.currency === 'USD' ? 'USD' : 'ARS',
              accountType: data.accountType || 'banco',
              majorAccountId: data.majorAccountId ? String(data.majorAccountId) : 'shared',
              status: data.status === 'disabled' ? 'disabled' : 'active',
              createdAt: Number(data.createdAt || 0),
            };
          })
        );
        ready.banks = true;
        checkDone();
      },
      () => {
        ready.banks = true;
        checkDone();
      }
    );

    const unsubTx = onSnapshot(
      query(collection(db, 'transactions'), orderBy('date', 'desc')),
      (snap) => {
        setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        ready.tx = true;
        checkDone();
      },
      () => {
        ready.tx = true;
        checkDone();
      }
    );

    const unsubCm = onSnapshot(
      collection(db, 'cash_movements'),
      (snap) => {
        setCashMovements(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        ready.cm = true;
        checkDone();
      },
      () => {
        ready.cm = true;
        checkDone();
      }
    );

    const unsubTreasuryCfg = onSnapshot(
      doc(db, 'settings', 'treasury'),
      (snap) => {
        if (!snap.exists()) {
          setMpReconciliation(null);
          return;
        }
        const data = snap.data() || {};
        const recAt = Number(data.mpReconciledAt || 0);
        if (recAt > 0) {
          setMpReconciliation({
            balance: Number(data.mpReconciledBalance || 0),
            reconciledAt: recAt,
            reconciledBy: data.mpReconciledBy ? String(data.mpReconciledBy) : undefined,
            note: data.mpReconciledNote ? String(data.mpReconciledNote) : undefined,
          });
        } else {
          setMpReconciliation(null);
        }
      },
      () => {}
    );

    refreshMp();

    return () => {
      unsubMajors();
      unsubCenters();
      unsubCosts();
      unsubBanks();
      unsubTx();
      unsubCm();
      unsubTreasuryCfg();
    };
  }, [user, refreshMp]);

  const treasury = useMemo(
    () =>
      computeEcosystemTreasury({
        majorAccounts,
        costCenters,
        costItems,
        bankAccounts,
        transactions,
        cashMovements,
        mpData,
        mpReconciliation,
      }),
    [
      majorAccounts,
      costCenters,
      costItems,
      bankAccounts,
      transactions,
      cashMovements,
      mpData,
      mpReconciliation,
    ]
  );

  return {
    loading,
    majorAccounts,
    costCenters,
    costItems,
    bankAccounts,
    transactions,
    cashMovements,
    mpData,
    mpReconciliation,
    treasury,
    refreshMp,
  };
}
