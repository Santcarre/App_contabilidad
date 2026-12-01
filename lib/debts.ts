import { convertAmountToBase, type RateRow } from "./currency";
import { round2 } from "./reports";

export type DebtDirection = "debo" | "me_deben";
export type DebtStatus = "activa" | "pagada" | "cancelada";
export type DebtDueStatus = "vencida" | "proxima" | "al_dia" | "sin_fecha" | "pagada" | "cancelada";

export interface DebtRecord {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  description?: string;
  principalOriginal: number;
  currencyOriginal: string;
  interestRate?: number | null;
  totalInstallments?: number | null;
  startDate: string;
  dueDate?: string | null;
  status: DebtStatus;
  initialTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPaymentRecord {
  id: string;
  debtId: string;
  amountOriginal: number;
  principalPortion: number;
  interestPortion: number;
  currencyOriginal: string;
  sourceId?: string;
  date: string;
  note?: string;
  transactionId?: string;
  createdAt: string;
}

export interface DebtSummary extends DebtRecord {
  paidPrincipal: number;
  paidInterest: number;
  remainingPrincipal: number;
  progressPct: number;
  paidInstallments: number;
  dueStatus: DebtDueStatus;
  daysUntilDue: number | null;
  principalBase: number;
  remainingBase: number;
  paidPrincipalBase: number;
  paidInterestBase: number;
}

export interface DebtsOverview {
  totalPayable: number;
  totalReceivable: number;
  netDebts: number;
  activeCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

export interface NetWorthSummary {
  walletsTotal: number;
  receivableTotal: number;
  payableTotal: number;
  netWorth: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseLocalDay(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function computeDueStatus(
  debt: Pick<DebtRecord, "status" | "dueDate">,
  remainingPrincipal: number,
  today: string
): { dueStatus: DebtDueStatus; daysUntilDue: number | null } {
  if (debt.status === "cancelada") return { dueStatus: "cancelada", daysUntilDue: null };
  if (debt.status === "pagada" || remainingPrincipal <= 0) return { dueStatus: "pagada", daysUntilDue: null };
  if (!debt.dueDate) return { dueStatus: "sin_fecha", daysUntilDue: null };

  const diffDays = Math.round((parseLocalDay(debt.dueDate) - parseLocalDay(today)) / MS_PER_DAY);
  if (diffDays < 0) return { dueStatus: "vencida", daysUntilDue: diffDays };
  if (diffDays <= 7) return { dueStatus: "proxima", daysUntilDue: diffDays };
  return { dueStatus: "al_dia", daysUntilDue: diffDays };
}

export function computeDebtSummary(
  debt: DebtRecord,
  paymentsForDebt: DebtPaymentRecord[],
  currencyBase: string,
  rateRows: RateRow[],
  today: string
): DebtSummary {
  let paidPrincipal = 0;
  let paidInterest = 0;
  for (const p of paymentsForDebt) {
    paidPrincipal += Number.isFinite(p.principalPortion) ? p.principalPortion : 0;
    paidInterest += Number.isFinite(p.interestPortion) ? p.interestPortion : 0;
  }
  paidPrincipal = round2(paidPrincipal);
  paidInterest = round2(paidInterest);

  const remainingPrincipal = Math.max(0, round2(debt.principalOriginal - paidPrincipal));
  const progressPct =
    debt.principalOriginal > 0 ? Math.min(100, round2((paidPrincipal / debt.principalOriginal) * 100)) : 100;
  const paidInstallments = paymentsForDebt.length;
  const { dueStatus, daysUntilDue } = computeDueStatus(debt, remainingPrincipal, today);

  const principalBase = round2(
    convertAmountToBase(debt.principalOriginal, debt.currencyOriginal, currencyBase, today, rateRows)
  );
  const remainingBase = round2(
    convertAmountToBase(remainingPrincipal, debt.currencyOriginal, currencyBase, today, rateRows)
  );
  const paidPrincipalBase = round2(
    convertAmountToBase(paidPrincipal, debt.currencyOriginal, currencyBase, today, rateRows)
  );
  const paidInterestBase = round2(
    convertAmountToBase(paidInterest, debt.currencyOriginal, currencyBase, today, rateRows)
  );

  return {
    ...debt,
    paidPrincipal,
    paidInterest,
    remainingPrincipal,
    progressPct,
    paidInstallments,
    dueStatus,
    daysUntilDue,
    principalBase,
    remainingBase,
    paidPrincipalBase,
    paidInterestBase,
  };
}

const URGENCY_RANK: Record<DebtDueStatus, number> = {
  vencida: 0,
  proxima: 1,
  al_dia: 2,
  sin_fecha: 3,
  pagada: 4,
  cancelada: 5,
};

export function sortDebtsByUrgency(debts: DebtSummary[]): DebtSummary[] {
  return [...debts].sort((a, b) => {
    const byRank = URGENCY_RANK[a.dueStatus] - URGENCY_RANK[b.dueStatus];
    if (byRank !== 0) return byRank;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    return b.remainingBase - a.remainingBase;
  });
}

export function summarizeDebts(debts: DebtSummary[]): DebtsOverview {
  let totalPayable = 0;
  let totalReceivable = 0;
  let activeCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;

  for (const d of debts) {
    if (d.status !== "activa" || d.remainingPrincipal <= 0) continue;
    activeCount += 1;
    if (d.direction === "debo") totalPayable += d.remainingBase;
    else totalReceivable += d.remainingBase;
    if (d.dueStatus === "vencida") overdueCount += 1;
    else if (d.dueStatus === "proxima") dueSoonCount += 1;
  }

  const payable = round2(totalPayable);
  const receivable = round2(totalReceivable);
  return {
    totalPayable: payable,
    totalReceivable: receivable,
    netDebts: round2(receivable - payable),
    activeCount,
    overdueCount,
    dueSoonCount,
  };
}

export function countDueAlertsByDirection(
  debts: DebtSummary[],
  direction: DebtDirection
): { overdueCount: number; dueSoonCount: number } {
  let overdueCount = 0;
  let dueSoonCount = 0;
  for (const d of debts) {
    if (d.direction !== direction || d.status !== "activa" || d.remainingPrincipal <= 0) continue;
    if (d.dueStatus === "vencida") overdueCount += 1;
    else if (d.dueStatus === "proxima") dueSoonCount += 1;
  }
  return { overdueCount, dueSoonCount };
}

export function suggestPaymentBreakdown(
  debt: Pick<DebtSummary, "remainingPrincipal" | "interestRate" | "totalInstallments" | "paidInstallments">
): { suggestedPrincipal: number | null; suggestedInterest: number } {
  const suggestedInterest =
    debt.interestRate && debt.interestRate > 0 ? round2(debt.remainingPrincipal * (debt.interestRate / 100)) : 0;

  if (debt.totalInstallments && debt.totalInstallments > 0) {
    const remainingInstallments = Math.max(1, debt.totalInstallments - debt.paidInstallments);
    const suggestedPrincipal = round2(
      Math.min(debt.remainingPrincipal, debt.remainingPrincipal / remainingInstallments)
    );
    return { suggestedPrincipal, suggestedInterest };
  }

  return { suggestedPrincipal: null, suggestedInterest };
}

export function computeNetWorth(walletsTotal: number, debts: DebtSummary[]): NetWorthSummary {
  const overview = summarizeDebts(debts);
  const wallets = round2(walletsTotal);
  return {
    walletsTotal: wallets,
    receivableTotal: overview.totalReceivable,
    payableTotal: overview.totalPayable,
    netWorth: round2(wallets + overview.totalReceivable - overview.totalPayable),
  };
}
