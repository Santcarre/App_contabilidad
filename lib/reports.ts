import { convertAmountToBase, type RateRow } from "./currency";

export interface ReportTransaction {
  id: string;
  type: "gasto" | "ingreso";
  amountBase: number;
  amountOriginal: number;
  currencyOriginal: string;
  date: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  sourceId: string;
  sourceName: string;
  sourceColor?: string;
  note?: string;
  transferId?: string;
}

export interface MonthSummary {
  income: number;
  expense: number;
  balance: number;
  prevIncome: number;
  prevExpense: number;
  prevBalance: number;
}

export interface TrendPoint {
  month: string;
  income: number;
  expense: number;
  balance: number;
}

export interface BreakdownItem {
  id: string;
  name: string;
  color: string;
  total: number;
  count: number;
  percentage: number;
}

export interface DailyPoint {
  date: string;
  balance: number;
}

/** Clave de un período de presupuesto: dia → YYYY-MM-DD, semana → lunes de esa semana, mes → YYYY-MM. */
export function budgetPeriodKey(periodo: BudgetPeriod, fecha: string): string {
  if (periodo === "dia") return fecha;
  if (periodo === "semana") return periodRange("week", fecha).start;
  return fecha.slice(0, 7);
}

/** Rango de un período de presupuesto sobre una fecha (misma semántica que periodRange). */
export function budgetPeriodRange(periodo: BudgetPeriod, fecha: string): { start: string; end: string } {
  const mapped: Period = periodo === "dia" ? "day" : periodo === "semana" ? "week" : "month";
  return periodRange(mapped, fecha);
}

export type BudgetPeriod = "dia" | "semana" | "mes";

export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function isInMonth(dateStr: string, month: string): boolean {
  return dateStr.startsWith(month);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function summarizeMonth(transactions: ReportTransaction[], month: string): { income: number; expense: number; balance: number } {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (!isInMonth(tx.date, month)) continue;
    if (tx.type === "ingreso") income += tx.amountBase;
    else expense += tx.amountBase;
  }
  return { income: round2(income), expense: round2(expense), balance: round2(income - expense) };
}

export function summarizeWithPrev(transactions: ReportTransaction[], month: string): MonthSummary {
  const current = summarizeMonth(transactions, month);
  const prevMonth = shiftMonth(month, -1);
  const prev = summarizeMonth(transactions, prevMonth);
  return { ...current, prevIncome: prev.income, prevExpense: prev.expense, prevBalance: prev.balance };
}

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function buildMonthlyTrend(transactions: ReportTransaction[], endMonth: string, count = 12): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = shiftMonth(endMonth, -i);
    const s = summarizeMonth(transactions, month);
    points.push({ month, ...s });
  }
  return points;
}

export function buildFullTrend(transactions: ReportTransaction[], endMonth: string): TrendPoint[] {
  let startMonth = endMonth;
  for (const tx of transactions) {
    const key = monthKey(tx.date);
    if (key < startMonth) startMonth = key;
  }
  if (startMonth > endMonth) return [];
  const points: TrendPoint[] = [];
  let month = startMonth;
  let guard = 0;
  while (month <= endMonth && guard < 600) {
    const s = summarizeMonth(transactions, month);
    points.push({ month, ...s });
    month = shiftMonth(month, 1);
    guard++;
  }
  return points;
}

export function buildCategoryBreakdown(
  transactions: ReportTransaction[],
  month: string,
  type: "gasto" | "ingreso"
): BreakdownItem[] {
  const totals = new Map<string, { name: string; color: string; total: number; count: number }>();
  let grandTotal = 0;
  for (const tx of transactions) {
    if (!isInMonth(tx.date, month) || tx.type !== type) continue;
    const entry = totals.get(tx.categoryId) ?? { name: tx.categoryName, color: tx.categoryColor, total: 0, count: 0 };
    entry.total += tx.amountBase;
    entry.count += 1;
    totals.set(tx.categoryId, entry);
    grandTotal += tx.amountBase;
  }
  return [...totals.entries()]
    .map(([id, e]) => ({
      id,
      name: e.name,
      color: e.color,
      total: round2(e.total),
      count: e.count,
      percentage: grandTotal > 0 ? round2((e.total / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function buildSourceBreakdown(transactions: ReportTransaction[], month: string, type: "gasto" | "ingreso"): BreakdownItem[] {
  const totals = new Map<string, { name: string; color: string; total: number; count: number }>();
  let grandTotal = 0;
  for (const tx of transactions) {
    if (!isInMonth(tx.date, month) || tx.type !== type) continue;
    const entry = totals.get(tx.sourceId) ?? { name: tx.sourceName, color: tx.sourceColor || "#64748b", total: 0, count: 0 };
    entry.total += tx.amountBase;
    entry.count += 1;
    totals.set(tx.sourceId, entry);
    grandTotal += tx.amountBase;
  }
  return [...totals.entries()]
    .map(([id, e]) => ({
      id,
      name: e.name,
      color: e.color,
      total: round2(e.total),
      count: e.count,
      percentage: grandTotal > 0 ? round2((e.total / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function buildDailyBalance(transactions: ReportTransaction[], month: string): DailyPoint[] {
  const byDay = new Map<string, number>();
  for (const tx of transactions) {
    if (!isInMonth(tx.date, month)) continue;
    byDay.set(tx.date, (byDay.get(tx.date) ?? 0) + (tx.type === "ingreso" ? tx.amountBase : -tx.amountBase));
  }
  const [year, m] = month.split("-").map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  let running = 0;
  const points: DailyPoint[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${month}-${String(day).padStart(2, "0")}`;
    running = round2(running + (byDay.get(dateStr) ?? 0));
    points.push({ date: dateStr, balance: running });
  }
  return points;
}

export type Period = "day" | "week" | "month";

function formatDate2(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return formatDate2(new Date(y, m - 1, d + days));
}

/** Rango inclusivo [start, end] del período; la semana empieza en lunes (ISO). */
export function periodRange(period: Period, dateStr: string): { start: string; end: string } {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (period === "day") return { start: dateStr, end: dateStr };
  if (period === "week") {
    const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7;
    return {
      start: formatDate2(new Date(y, m - 1, d - weekday)),
      end: formatDate2(new Date(y, m - 1, d - weekday + 6)),
    };
  }
  return {
    start: formatDate2(new Date(y, m - 1, 1)),
    end: formatDate2(new Date(y, m, 0)),
  };
}

/** Fecha del período anterior equivalente (misma posición dentro del período). */
export function previousPeriodDate(period: Period, dateStr: string): string {
  if (period === "day") return shiftDate(dateStr, -1);
  if (period === "week") return shiftDate(dateStr, -7);
  const [y, m] = dateStr.split("-").map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-01`;
}

export function summarizeRange(
  transactions: ReportTransaction[],
  start: string,
  end: string
): { income: number; expense: number; balance: number } {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.date < start || tx.date > end) continue;
    if (tx.type === "ingreso") income += tx.amountBase;
    else expense += tx.amountBase;
  }
  return { income: round2(income), expense: round2(expense), balance: round2(income - expense) };
}

export function summarizeWithPrevPeriod(
  transactions: ReportTransaction[],
  period: Period,
  dateStr: string
): MonthSummary {
  const range = periodRange(period, dateStr);
  const current = summarizeRange(transactions, range.start, range.end);
  const prevRange = periodRange(period, previousPeriodDate(period, dateStr));
  const prev = summarizeRange(transactions, prevRange.start, prevRange.end);
  return { ...current, prevIncome: prev.income, prevExpense: prev.expense, prevBalance: prev.balance };
}

export function excludeTransfers<T extends { transferId?: string }>(transactions: T[]): T[] {
  return transactions.filter((tx) => !tx.transferId);
}

export interface SavingsRatePoint {
  month: string;
  income: number;
  expense: number;
  saved: number;
  savingsRate: number | null;
}

export function buildSavingsRateTrend(trend: TrendPoint[]): SavingsRatePoint[] {
  return trend.map((t) => {
    const saved = round2(t.income - t.expense);
    const savingsRate = t.income > 0 ? round2(((t.income - t.expense) / t.income) * 100) : null;
    return { month: t.month, income: t.income, expense: t.expense, saved, savingsRate };
  });
}

export interface WeekdaySpendingPoint {
  dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  total: number;
  count: number;
  average: number;
}

const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

export function buildWeekdaySpending(transactions: ReportTransaction[], month: string): WeekdaySpendingPoint[] {
  const buckets = WEEKDAY_LABELS.map((label, i) => ({
    dayIndex: i as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    label,
    total: 0,
    count: 0,
  }));

  for (const tx of transactions) {
    if (tx.type !== "gasto" || !isInMonth(tx.date, month)) continue;
    const parts = tx.date.split("-").map(Number);
    if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) continue;
    const [y, m, d] = parts;
    const idx = (new Date(y, m - 1, d).getDay() + 6) % 7;
    buckets[idx].total += tx.amountBase;
    buckets[idx].count += 1;
  }

  return buckets.map((b) => ({
    dayIndex: b.dayIndex,
    label: b.label,
    total: round2(b.total),
    count: b.count,
    average: b.count > 0 ? round2(b.total / b.count) : 0,
  }));
}

export interface CategoryTrendSeries {
  id: string;
  name: string;
  color: string;
}

export interface CategoryTrendPoint {
  month: string;
  [categoryId: string]: string | number;
}

export interface CategoryTrendData {
  series: CategoryTrendSeries[];
  points: CategoryTrendPoint[];
}

export function buildCategoryMonthlyTrend(
  transactions: ReportTransaction[],
  endMonth: string,
  type: "gasto" | "ingreso",
  topN = 5
): CategoryTrendData {
  const relevant = transactions.filter((tx) => tx.type === type && monthKey(tx.date) <= endMonth);
  if (relevant.length === 0) return { series: [], points: [] };

  let startMonth = endMonth;
  const catTotals = new Map<string, { name: string; color: string; total: number }>();
  for (const tx of relevant) {
    const mk = monthKey(tx.date);
    if (mk < startMonth) startMonth = mk;
    const id = tx.categoryId || "sin-categoria";
    const entry = catTotals.get(id) ?? { name: tx.categoryName, color: tx.categoryColor, total: 0 };
    entry.total += tx.amountBase;
    catTotals.set(id, entry);
  }
  if (startMonth > endMonth) return { series: [], points: [] };

  const sorted = [...catTotals.entries()].sort((a, b) => b[1].total - a[1].total);
  const topIds = new Set(sorted.slice(0, topN).map(([id]) => id));
  const hasOthers = sorted.length > topN;

  const series: CategoryTrendSeries[] = sorted.slice(0, topN).map(([id, info]) => ({
    id,
    name: info.name,
    color: info.color,
  }));
  if (hasOthers) {
    series.push({ id: "otros", name: "Otros", color: "slate-500" });
  }

  const byMonth = new Map<string, Map<string, number>>();
  for (const tx of relevant) {
    const mk = monthKey(tx.date);
    const rawId = tx.categoryId || "sin-categoria";
    const bucketId = topIds.has(rawId) ? rawId : "otros";
    let monthMap = byMonth.get(mk);
    if (!monthMap) {
      monthMap = new Map();
      byMonth.set(mk, monthMap);
    }
    monthMap.set(bucketId, (monthMap.get(bucketId) ?? 0) + tx.amountBase);
  }

  const points: CategoryTrendPoint[] = [];
  let current = startMonth;
  let guard = 0;
  while (current <= endMonth && guard < 600) {
    const monthMap = byMonth.get(current);
    const point: CategoryTrendPoint = { month: current };
    for (const s of series) {
      point[s.id] = round2(monthMap?.get(s.id) ?? 0);
    }
    points.push(point);
    current = shiftMonth(current, 1);
    guard++;
  }

  return { series, points };
}

export interface RawBudgetRow {
  id: string;
  categoryId: string;
  limitAmount: number;
  periodKey: string;
  currencyBase: string;
  periodo: BudgetPeriod;
}

export interface BudgetVsActualItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  limit: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: "ok" | "warning" | "exceeded";
}

export function buildBudgetVsActual(
  budgets: RawBudgetRow[],
  transactions: ReportTransaction[],
  categories: Map<string, { name: string; color: string }>,
  month: string,
  currencyBase: string,
  rateRows: RateRow[]
): BudgetVsActualItem[] {
  const spentByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== "gasto" || !isInMonth(tx.date, month)) continue;
    spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) ?? 0) + tx.amountBase);
  }

  const refDate = `${month}-01`;
  return budgets
    .filter((b) => b.periodo === "mes" && b.periodKey === month)
    .map((b) => {
      const cat = categories.get(b.categoryId);
      const limit = round2(
        convertAmountToBase(Number.isFinite(b.limitAmount) ? b.limitAmount : 0, b.currencyBase || "COP", currencyBase, refDate, rateRows)
      );
      const spent = round2(spentByCategory.get(b.categoryId) ?? 0);
      const remaining = round2(limit - spent);
      const percentage = limit > 0 ? round2((spent / limit) * 100) : 0;
      const status: "ok" | "warning" | "exceeded" =
        percentage >= 100 ? "exceeded" : percentage >= 80 ? "warning" : "ok";
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: cat?.name ?? "Desconocida",
        categoryColor: cat?.color ?? "gray-500",
        limit,
        spent,
        remaining,
        percentage,
        status,
      };
    })
    .sort((a, b) => b.percentage - a.percentage);
}
