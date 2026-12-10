export type AutoSourceKey =
  | 'travelcab'
  | 'travelapp'
  | 'experience'
  | 'lunaviajera'
  | 'rewards';

export const AUTO_SOURCE_LABELS: Record<AutoSourceKey, string> = {
  travelcab: 'TravelCab (Viajes y Flota)',
  travelapp: 'TravelApp (Turismo Emisivo)',
  experience: 'Experience (Excursiones y B2B)',
  lunaviajera: 'Luna Viajera (NOA)',
  rewards: 'Rewards (Fidelización)',
};

export const MAJOR_ACCOUNT_COLORS = [
  '#0a2a5b',
  '#ff6b00',
  '#059669',
  '#7c3aed',
  '#0284c7',
  '#d97706',
  '#e11d48',
  '#475569',
];

export type EcosystemCurrency = 'ARS' | 'USD';
export type MovementKind =
  | 'standard'
  | 'unit_transfer'
  | 'budget_allocation'
  | 'budget_return';
export type CostClassification = 'fijo' | 'variable' | 'operativo';

export interface MajorAccount {
  id: string;
  name: string;
  code: string;
  description?: string;
  color: string;
  currency: EcosystemCurrency;
  openingBalance: number;
  autoSourceKeys: AutoSourceKey[];
  linkedCollectorAccountId: string;
  status: 'active' | 'archived';
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
}

export interface CostCenter {
  id: string;
  majorAccountId: string;
  name: string;
  code?: string;
  periodLabel?: string;
  allocatedAmount: number;
  status: 'active' | 'archived';
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
}

export interface EcosystemCostItem {
  id: string;
  concept: string;
  costType: 'fijo' | 'variable';
  category: string;
  majorAccountId: string;
  costCenterId?: string;
  fundingAccountId?: string;
  amount: number;
  frequency: 'mensual' | 'quincenal' | 'semanal' | 'anual' | 'unico';
  dueDay?: number;
  isTemporary?: boolean;
  remainingInstallments?: number;
  lastPaidAt?: number;
  status: 'active' | 'paused' | 'completed';
  createdAt: number;
}

export interface CollectorAccount {
  id: string;
  name: string;
  bank: string;
  cbu: string;
  balance: number;
  currency?: EcosystemCurrency;
  accountType?: 'mercadopago' | 'banco' | 'billetera' | 'efectivo';
  majorAccountId?: string; // 'shared' o ID de Cuenta Mayor
  status?: 'active' | 'disabled';
  createdAt?: number;
}

export function formatEcosystemMoney(n: number, currency = 'ARS'): string {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const prefix = currency === 'USD' ? 'U$D ' : '$';
  const sign = num < -0.004 ? '-' : '';
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  const formatted = hasCents
    ? abs.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(abs).toLocaleString('es-AR');
  return `${sign}${prefix}${formatted}`;
}

export interface MpReconciliationConfig {
  balance: number;
  reconciledAt: number;
  reconciledBy?: string;
  note?: string;
}

export interface MpCollectorSlotStatus {
  slotId: string;
  envKey: string;
  label: string;
  configured: boolean;
  connected: boolean;
  isSharedWithPrimary: boolean;
  nickname?: string;
  email?: string;
  collectorId?: string;
  cuit?: string;
  isTestUser?: boolean;
  availableBalance: number;
  unavailableBalance: number;
  totalAmount: number;
  error?: string;
}

export interface MpBalanceSummary {
  loaded: boolean;
  loading: boolean;
  connected: boolean;
  available: number;
  unavailable: number;
  total: number;
  environment?: 'production' | 'sandbox' | 'disconnected';
  balanceSource?: string;
  nickname?: string;
  collectorId?: string;
  cuit?: string;
  isTestUser?: boolean;
  approvedPaymentsCount?: number;
  approvedPaymentsNetTotal?: number;
  approvedPayments?: Array<{
    id: string;
    dateApprovedMs: number;
    grossAmount: number;
    netAmount: number;
  }>;
  recentPayments?: Array<{
    id: string;
    date_approved: string | null;
    transaction_amount: number;
    net_amount?: number;
    description: string;
    payment_method_id: string | null;
    payer_email?: string | null;
  }>;
  marketplace?: {
    configured?: boolean;
    connected?: boolean;
    nickname?: string;
    collectorId?: string;
    isTestUser?: boolean;
    error?: string;
  };
  unitCollectors?: MpCollectorSlotStatus[];
  error?: string;
  updatedAt?: string;
}

export interface UnifiedFinancialMovement {
  id: string;
  sourceCollection: 'transactions' | 'cash_movements';
  rawId: string;
  dateMs: number;
  concept: string;
  type: 'ingreso' | 'egreso';
  kind: MovementKind;
  costCategory: CostClassification;
  amount: number;
  currency: string;
  majorAccountId?: string;
  majorAccountName?: string;
  costCenterId?: string;
  costCenterName?: string;
  fromMajorAccountId?: string;
  toMajorAccountId?: string;
  fundingAccountId?: string;
  businessUnit?: string;
  autoSourceKey?: AutoSourceKey;
  category?: string;
  source?: string;
  paymentId?: string;
  branchName?: string;
  userEmail?: string;
}

export interface CostCenterSummary extends CostCenter {
  majorAccountName: string;
  majorAccountColor: string;
  spentAmount: number;
  availableBalance: number;
  utilizationPct: number;
}

export interface MajorAccountSummary extends MajorAccount {
  inflows: number;
  transfersIn: number;
  transfersOut: number;
  directExpenses: number;
  fixedCostsSpent: number;
  variableCostsSpent: number;
  netAllocatedToCostCenters: number;
  mainAvailableBalance: number;
  subVaultsAvailableBalance: number;
  totalUnitBalance: number;
  costCenters: CostCenterSummary[];
  recentMovements: UnifiedFinancialMovement[];
}

export interface EcosystemTreasurySummary {
  physicalLiquidityTotal: number;
  mpPhysicalLiquidity: number;
  mpEffectiveAvailable: number;
  mpRawApiAvailable: number;
  mpIsReconciled: boolean;
  mpReconciledAt?: number;
  mpPostReconciliationInflows: number;
  mpOutflowsDeducted: number;
  manualAccountsLiquidity: number;
  unitsMainBalanceTotal: number;
  unitsSubVaultsBalanceTotal: number;
  unitsTotalEquity: number;
  monthlyFixedCommitment: number;
  currentMonthInflows: number;
  currentMonthFixedSpent: number;
  currentMonthVariableSpent: number;
  unassignedNetBalance: number;
  unassignedInflows: number;
  unassignedOutflows: number;
  majorAccountSummaries: MajorAccountSummary[];
  allCostCenterSummaries: CostCenterSummary[];
  unassignedMovements: UnifiedFinancialMovement[];
  movements: UnifiedFinancialMovement[];
  mpPartitionByUnit: Array<{
    majorAccountId: string;
    name: string;
    color: string;
    collectorSlotId: string;
    unitTotalBalance: number;
  }>;
}

export function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof (val as { toMillis?: () => number })?.toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function inferAutoSourceKey(raw: {
  autoSourceKey?: string;
  businessUnit?: string;
  category?: string;
  source?: string;
  concept?: string;
  description?: string;
}): AutoSourceKey | undefined {
  const explicit = String(raw.autoSourceKey || '').trim().toLowerCase();
  if (
    explicit === 'travelcab' ||
    explicit === 'travelapp' ||
    explicit === 'experience' ||
    explicit === 'lunaviajera' ||
    explicit === 'rewards'
  ) {
    return explicit;
  }

  const hay = [
    raw.businessUnit,
    raw.category,
    raw.source,
    raw.concept,
    raw.description,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (!hay) return undefined;
  if (hay.includes('lunaviajera') || hay.includes('luna viajera')) return 'lunaviajera';
  if (hay.includes('travelcab') || hay.includes('chofer') || hay.includes('viaje')) return 'travelcab';
  if (hay.includes('reward')) return 'rewards';
  if (hay.includes('experience') || hay.includes('excurs') || hay.includes('turismo receptivo')) {
    return 'experience';
  }
  if (hay.includes('travelapp') || hay.includes('travelmarket')) return 'travelapp';
  return undefined;
}

export function normalizeFinancialMovements(
  transactions: Array<Record<string, any>>,
  cashMovements: Array<Record<string, any>>
): UnifiedFinancialMovement[] {
  const seenCashMovementIds = new Set<string>();
  const seenPaymentIds = new Set<string>();
  const normalized: UnifiedFinancialMovement[] = [];

  for (const tx of transactions) {
    const rawId = String(tx.id || '');
    if (tx.cashMovementId) seenCashMovementIds.add(String(tx.cashMovementId));
    if (tx.paymentId) seenPaymentIds.add(String(tx.paymentId));

    const typeNorm: 'ingreso' | 'egreso' =
      String(tx.type || '').toLowerCase() === 'ingreso' ? 'ingreso' : 'egreso';
    const kindNorm: MovementKind =
      tx.kind === 'unit_transfer' ||
      tx.kind === 'budget_allocation' ||
      tx.kind === 'budget_return'
        ? tx.kind
        : 'standard';

    const costCatNorm: CostClassification =
      tx.costCategory === 'fijo' || tx.costCategory === 'variable'
        ? tx.costCategory
        : 'operativo';

    normalized.push({
      id: `tx_${rawId}`,
      sourceCollection: 'transactions',
      rawId,
      dateMs: toTimestampMs(tx.date || tx.createdAt || tx.registeredAt) || Date.now(),
      concept: String(tx.concept || tx.description || 'Movimiento contable'),
      type: typeNorm,
      kind: kindNorm,
      costCategory: costCatNorm,
      amount: Math.abs(Number(tx.amount || 0)),
      currency: String(tx.currency || 'ARS'),
      majorAccountId: tx.majorAccountId ? String(tx.majorAccountId) : undefined,
      majorAccountName: tx.majorAccountName ? String(tx.majorAccountName) : undefined,
      costCenterId: tx.costCenterId ? String(tx.costCenterId) : undefined,
      costCenterName: tx.costCenterName ? String(tx.costCenterName) : undefined,
      fromMajorAccountId: tx.fromMajorAccountId ? String(tx.fromMajorAccountId) : undefined,
      toMajorAccountId: tx.toMajorAccountId ? String(tx.toMajorAccountId) : undefined,
      fundingAccountId: tx.fundingAccountId ? String(tx.fundingAccountId) : undefined,
      businessUnit: tx.businessUnit ? String(tx.businessUnit) : undefined,
      autoSourceKey: inferAutoSourceKey(tx),
      category: tx.category ? String(tx.category) : undefined,
      source: tx.source ? String(tx.source) : undefined,
      paymentId: tx.paymentId ? String(tx.paymentId) : undefined,
      branchName: tx.branchName ? String(tx.branchName) : undefined,
      userEmail: tx.userEmail || tx.actor ? String(tx.userEmail || tx.actor) : undefined,
    });
  }

  for (const cm of cashMovements) {
    const rawId = String(cm.id || '');
    if (seenCashMovementIds.has(rawId)) continue;
    if (cm.paymentId && seenPaymentIds.has(String(cm.paymentId))) continue;

    const typeNorm: 'ingreso' | 'egreso' =
      String(cm.type || '').toLowerCase() === 'ingreso' ? 'ingreso' : 'egreso';

    const costCatNorm: CostClassification =
      cm.costCategory === 'fijo' || cm.costCategory === 'variable'
        ? cm.costCategory
        : 'operativo';

    normalized.push({
      id: `cm_${rawId}`,
      sourceCollection: 'cash_movements',
      rawId,
      dateMs: toTimestampMs(cm.timestamp || cm.createdAt || cm.date || cm.registeredAt) || Date.now(),
      concept: String(cm.concept || cm.description || cm.category || 'Movimiento de caja'),
      type: typeNorm,
      kind: 'standard',
      costCategory: costCatNorm,
      amount: Math.abs(Number(cm.amount || 0)),
      currency: String(cm.currency || 'ARS'),
      majorAccountId: cm.majorAccountId ? String(cm.majorAccountId) : undefined,
      majorAccountName: cm.majorAccountName ? String(cm.majorAccountName) : undefined,
      costCenterId: cm.costCenterId ? String(cm.costCenterId) : undefined,
      costCenterName: cm.costCenterName ? String(cm.costCenterName) : undefined,
      fundingAccountId: cm.fundingAccountId ? String(cm.fundingAccountId) : undefined,
      businessUnit: cm.businessUnit ? String(cm.businessUnit) : undefined,
      autoSourceKey: inferAutoSourceKey(cm),
      category: cm.category ? String(cm.category) : undefined,
      source: cm.source ? String(cm.source) : undefined,
      paymentId: cm.paymentId ? String(cm.paymentId) : undefined,
      branchName: cm.branchName ? String(cm.branchName) : undefined,
      userEmail: cm.userEmail || cm.actor ? String(cm.userEmail || cm.actor) : undefined,
    });
  }

  normalized.sort((a, b) => b.dateMs - a.dateMs);
  return normalized;
}

export function monthlyEquivalentAmount(item: EcosystemCostItem): number {
  const amt = Number(item.amount || 0);
  switch (item.frequency) {
    case 'semanal':
      return amt * 4;
    case 'quincenal':
      return amt * 2;
    case 'anual':
      return Math.round(amt / 12);
    case 'unico':
      return 0;
    case 'mensual':
    default:
      return amt;
  }
}

export function computeEcosystemTreasury(params: {
  majorAccounts: MajorAccount[];
  costCenters: CostCenter[];
  costItems: EcosystemCostItem[];
  bankAccounts: CollectorAccount[];
  transactions: Array<Record<string, any>>;
  cashMovements: Array<Record<string, any>>;
  mpData: MpBalanceSummary;
  mpReconciliation?: MpReconciliationConfig | null;
}): EcosystemTreasurySummary {
  const {
    majorAccounts,
    costCenters,
    costItems,
    bankAccounts,
    transactions,
    cashMovements,
    mpData,
    mpReconciliation,
  } = params;

  const activeAccounts = majorAccounts.filter((a) => a.status !== 'archived');
  const activeAccountById = new Map<string, MajorAccount>();
  activeAccounts.forEach((a) => activeAccountById.set(a.id, a));

  const activeCostCenters = costCenters.filter(
    (cc) => cc.status !== 'archived' && activeAccountById.has(cc.majorAccountId)
  );
  const activeCostCenterById = new Map<string, CostCenter>();
  activeCostCenters.forEach((cc) => activeCostCenterById.set(cc.id, cc));

  const movements = normalizeFinancialMovements(transactions, cashMovements);

  const resolveMajorAccountId = (mov: UnifiedFinancialMovement): string | undefined => {
    if (mov.majorAccountId && activeAccountById.has(mov.majorAccountId)) {
      return mov.majorAccountId;
    }
    if (mov.costCenterId && activeCostCenterById.has(mov.costCenterId)) {
      return activeCostCenterById.get(mov.costCenterId)!.majorAccountId;
    }

    const candidateName = (mov.majorAccountName || mov.businessUnit || '').trim().toLowerCase();
    if (candidateName) {
      const byExactName = activeAccounts.find(
        (acc) =>
          acc.name.trim().toLowerCase() === candidateName ||
          (acc.code && acc.code.trim().toLowerCase() === candidateName)
      );
      if (byExactName) return byExactName.id;
    }

    if (mov.autoSourceKey) {
      const bySourceKey = activeAccounts.find((acc) =>
        acc.autoSourceKeys?.includes(mov.autoSourceKey!)
      );
      if (bySourceKey) return bySourceKey.id;
    }

    return undefined;
  };

  // Acumuladores por Cuenta Mayor y Centro de Costo
  const unitStats = new Map<
    string,
    {
      inflows: number;
      transfersIn: number;
      transfersOut: number;
      directExpenses: number;
      fixedCostsSpent: number;
      variableCostsSpent: number;
      recentMovements: UnifiedFinancialMovement[];
    }
  >();
  activeAccounts.forEach((acc) => {
    unitStats.set(acc.id, {
      inflows: 0,
      transfersIn: 0,
      transfersOut: 0,
      directExpenses: 0,
      fixedCostsSpent: 0,
      variableCostsSpent: 0,
      recentMovements: [],
    });
  });

  const ccSpentMap = new Map<string, number>();
  activeCostCenters.forEach((cc) => ccSpentMap.set(cc.id, 0));

  const unassignedMovements: UnifiedFinancialMovement[] = [];
  let unassignedInflows = 0;
  let unassignedOutflows = 0;

  const nowDate = new Date();
  const monthStartMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1).getTime();
  let currentMonthInflows = 0;
  let currentMonthFixedSpent = 0;
  let currentMonthVariableSpent = 0;

  for (const mov of movements) {
    // Los movimientos internos de sobre presupuestario (asignar / devolver) no son ingresos ni gastos reales
    if (mov.kind === 'budget_allocation' || mov.kind === 'budget_return') {
      const targetId = resolveMajorAccountId(mov);
      if (targetId && unitStats.has(targetId)) {
        unitStats.get(targetId)!.recentMovements.push(mov);
      }
      continue;
    }

    if (mov.kind === 'unit_transfer') {
      if (mov.fromMajorAccountId && unitStats.has(mov.fromMajorAccountId)) {
        const fromBucket = unitStats.get(mov.fromMajorAccountId)!;
        fromBucket.transfersOut += mov.amount;
        fromBucket.recentMovements.push(mov);
      }
      if (mov.toMajorAccountId && unitStats.has(mov.toMajorAccountId)) {
        const toBucket = unitStats.get(mov.toMajorAccountId)!;
        toBucket.transfersIn += mov.amount;
        toBucket.recentMovements.push(mov);
      }
      continue;
    }

    // Estadísticas del mes corriente
    if (mov.dateMs >= monthStartMs) {
      if (mov.type === 'ingreso') {
        currentMonthInflows += mov.amount;
      } else if (mov.costCategory === 'fijo') {
        currentMonthFixedSpent += mov.amount;
      } else {
        currentMonthVariableSpent += mov.amount;
      }
    }

    const resolvedAccId = resolveMajorAccountId(mov);
    if (!resolvedAccId || !unitStats.has(resolvedAccId)) {
      unassignedMovements.push(mov);
      if (mov.type === 'ingreso') unassignedInflows += mov.amount;
      else unassignedOutflows += mov.amount;
      continue;
    }

    const bucket = unitStats.get(resolvedAccId)!;
    bucket.recentMovements.push(mov);

    if (mov.type === 'ingreso') {
      bucket.inflows += mov.amount;
    } else {
      if (mov.costCategory === 'fijo') bucket.fixedCostsSpent += mov.amount;
      else bucket.variableCostsSpent += mov.amount;

      const belongsToActiveCc =
        mov.costCenterId &&
        activeCostCenterById.has(mov.costCenterId) &&
        activeCostCenterById.get(mov.costCenterId)!.majorAccountId === resolvedAccId;

      if (belongsToActiveCc) {
        ccSpentMap.set(
          mov.costCenterId!,
          (ccSpentMap.get(mov.costCenterId!) || 0) + mov.amount
        );
      } else {
        bucket.directExpenses += mov.amount;
      }
    }
  }

  const allCostCenterSummaries: CostCenterSummary[] = activeCostCenters.map((cc) => {
    const parent = activeAccountById.get(cc.majorAccountId)!;
    const spent = ccSpentMap.get(cc.id) || 0;
    const allocated = Number(cc.allocatedAmount || 0);
    return {
      ...cc,
      majorAccountName: parent.name,
      majorAccountColor: parent.color || '#0a2a5b',
      spentAmount: spent,
      availableBalance: allocated - spent,
      utilizationPct:
        allocated > 0 ? Math.min(100, Math.round((spent / allocated) * 100)) : 0,
    };
  });

  const majorAccountSummaries: MajorAccountSummary[] = activeAccounts.map((acc) => {
    const stats = unitStats.get(acc.id)!;
    const unitCcs = allCostCenterSummaries.filter((cc) => cc.majorAccountId === acc.id);
    const netAllocatedToCostCenters = unitCcs.reduce(
      (sum, cc) => sum + Number(cc.allocatedAmount || 0),
      0
    );
    const subVaultsAvailableBalance = unitCcs.reduce(
      (sum, cc) => sum + cc.availableBalance,
      0
    );
    const mainAvailableBalance =
      Number(acc.openingBalance || 0) +
      stats.inflows +
      stats.transfersIn -
      stats.transfersOut -
      stats.directExpenses -
      netAllocatedToCostCenters;

    return {
      ...acc,
      inflows: stats.inflows,
      transfersIn: stats.transfersIn,
      transfersOut: stats.transfersOut,
      directExpenses: stats.directExpenses,
      fixedCostsSpent: stats.fixedCostsSpent,
      variableCostsSpent: stats.variableCostsSpent,
      netAllocatedToCostCenters,
      mainAvailableBalance,
      subVaultsAvailableBalance,
      totalUnitBalance: mainAvailableBalance + subVaultsAvailableBalance,
      costCenters: unitCcs,
      recentMovements: stats.recentMovements.slice(0, 10),
    };
  });

  // Liquidez física real (sin duplicar cuentas MP compartidas, con conciliación y egresos MP en vivo)
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const mpRawApiAvailable = round2(Number(mpData.available || 0));

  let mpEffectiveAvailable = mpRawApiAvailable;
  let mpIsReconciled = false;
  let mpReconciledAt: number | undefined = undefined;
  let mpPostReconciliationInflows = 0;
  let mpOutflowsDeducted = 0;

  const isMpPrimaryMovement = (m: UnifiedFinancialMovement) =>
    (m.fundingAccountId || 'mp_primary') === 'mp_primary';

  if (mpData.balanceSource === 'mp_account_balance' && !(mpReconciliation && mpReconciliation.reconciledAt > 0)) {
    mpEffectiveAvailable = mpRawApiAvailable;
  } else if (mpReconciliation && mpReconciliation.reconciledAt > 0) {
    mpIsReconciled = true;
    mpReconciledAt = mpReconciliation.reconciledAt;
    const recAt = mpReconciliation.reconciledAt;

    const postMpApiInflows = (mpData.approvedPayments || [])
      .filter((p) => p.dateApprovedMs > recAt)
      .reduce((sum, p) => sum + Number(p.netAmount || 0), 0);

    const postManualMpInflows = movements
      .filter(
        (m) =>
          m.kind === 'standard' &&
          m.type === 'ingreso' &&
          m.fundingAccountId === 'mp_primary' &&
          m.source !== 'mercadopago_ipn' &&
          m.dateMs > recAt
      )
      .reduce((sum, m) => sum + Number(m.amount || 0), 0);

    const postMpOutflows = movements
      .filter(
        (m) =>
          m.kind === 'standard' &&
          m.type === 'egreso' &&
          m.fundingAccountId === 'mp_primary' &&
          m.dateMs > recAt
      )
      .reduce((sum, m) => sum + Number(m.amount || 0), 0);

    mpPostReconciliationInflows = round2(postMpApiInflows + postManualMpInflows);
    mpOutflowsDeducted = round2(postMpOutflows);
    mpEffectiveAvailable = round2(
      Number(mpReconciliation.balance || 0) + mpPostReconciliationInflows - mpOutflowsDeducted
    );
  } else {
    const allMpOutflows = movements
      .filter(
        (m) =>
          m.kind === 'standard' &&
          m.type === 'egreso' &&
          isMpPrimaryMovement(m) &&
          m.fundingAccountId === 'mp_primary'
      )
      .reduce((sum, m) => sum + Number(m.amount || 0), 0);

    const allManualMpInflows = movements
      .filter(
        (m) =>
          m.kind === 'standard' &&
          m.type === 'ingreso' &&
          m.fundingAccountId === 'mp_primary' &&
          m.source !== 'mercadopago_ipn'
      )
      .reduce((sum, m) => sum + Number(m.amount || 0), 0);

    mpPostReconciliationInflows = round2(allManualMpInflows);
    mpOutflowsDeducted = round2(allMpOutflows);
    mpEffectiveAvailable = round2(mpRawApiAvailable + mpPostReconciliationInflows - mpOutflowsDeducted);
  }

  let mpPhysicalLiquidity = 0;
  if (Array.isArray(mpData.unitCollectors) && mpData.unitCollectors.length > 0) {
    const countedCollectors = new Set<string>();
    for (const slot of mpData.unitCollectors) {
      if (!slot.connected) continue;
      const dedupeKey = slot.collectorId || slot.slotId;
      if (slot.isSharedWithPrimary || countedCollectors.has(dedupeKey)) continue;
      countedCollectors.add(dedupeKey);
      if (slot.slotId === 'mp_primary') {
        mpPhysicalLiquidity += mpEffectiveAvailable;
      } else {
        mpPhysicalLiquidity += Number(slot.availableBalance || 0);
      }
    }
    if (countedCollectors.size === 0 && (mpData.connected || mpIsReconciled)) {
      mpPhysicalLiquidity = mpEffectiveAvailable;
    }
  } else if (mpData.connected || mpIsReconciled) {
    mpPhysicalLiquidity = mpEffectiveAvailable;
  }
  mpPhysicalLiquidity = round2(mpPhysicalLiquidity);

  const manualAccountsLiquidity = round2(
    bankAccounts
      .filter((b) => b.status !== 'disabled')
      .reduce((sum, b) => sum + Number(b.balance || 0), 0)
  );

  const physicalLiquidityTotal = round2(mpPhysicalLiquidity + manualAccountsLiquidity);

  const unitsMainBalanceTotal = majorAccountSummaries.reduce(
    (sum, u) => sum + u.mainAvailableBalance,
    0
  );
  const unitsSubVaultsBalanceTotal = majorAccountSummaries.reduce(
    (sum, u) => sum + u.subVaultsAvailableBalance,
    0
  );
  const unitsTotalEquity = unitsMainBalanceTotal + unitsSubVaultsBalanceTotal;

  const monthlyFixedCommitment = costItems
    .filter((item) => item.status === 'active' && item.costType === 'fijo')
    .reduce((sum, item) => sum + monthlyEquivalentAmount(item), 0);

  const mpPartitionByUnit = majorAccountSummaries
    .filter((u) => (u.linkedCollectorAccountId || 'mp_primary').startsWith('mp_'))
    .map((u) => ({
      majorAccountId: u.id,
      name: u.name,
      color: u.color || '#0a2a5b',
      collectorSlotId: u.linkedCollectorAccountId || 'mp_primary',
      unitTotalBalance: u.totalUnitBalance,
    }));

  return {
    physicalLiquidityTotal,
    mpPhysicalLiquidity,
    mpEffectiveAvailable,
    mpRawApiAvailable,
    mpIsReconciled,
    mpReconciledAt,
    mpPostReconciliationInflows,
    mpOutflowsDeducted,
    manualAccountsLiquidity,
    unitsMainBalanceTotal,
    unitsSubVaultsBalanceTotal,
    unitsTotalEquity,
    monthlyFixedCommitment,
    currentMonthInflows,
    currentMonthFixedSpent,
    currentMonthVariableSpent,
    unassignedNetBalance: unassignedInflows - unassignedOutflows,
    unassignedInflows,
    unassignedOutflows,
    majorAccountSummaries,
    allCostCenterSummaries,
    unassignedMovements,
    movements,
    mpPartitionByUnit,
  };
}
