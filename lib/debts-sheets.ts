import { convertAmountToBase, parseStoredRate, rateForTarget, type RateRow } from "./currency";
import type { DebtDirection, DebtPaymentRecord, DebtRecord, DebtStatus } from "./debts";
import { round2 } from "./reports";

export function parseConfigRows(rows: any[][]): Record<string, any> {
  const config: Record<string, any> = {};
  for (const row of rows) {
    if (!row[0] || row[0] === "key") continue;
    try {
      config[row[0]] = JSON.parse(row[1]);
    } catch {
      config[row[0]] = row[1];
    }
  }
  return config;
}

export function parseRateRows(rows: any[][]): RateRow[] {
  return rows
    .slice(1)
    .filter((r) => r[0])
    .map((r) => ({
      baseCurrency: r[0],
      targetCurrency: r[1],
      rate: parseStoredRate(r[2]),
      source: r[3] === "manual" ? "manual" : "auto",
      date: r[4],
      fetchedAt: r[5],
    }));
}

export function parseDebtRows(rows: any[][]): Array<DebtRecord & { rowNumber: number }> {
  const result: Array<DebtRecord & { rowNumber: number }> = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const interestRaw = r[6] !== undefined && r[6] !== "" ? parseFloat(r[6]) : null;
    const installmentsRaw = r[7] !== undefined && r[7] !== "" ? parseInt(r[7], 10) : null;
    result.push({
      id: r[0],
      direction: (r[1] === "me_deben" ? "me_deben" : "debo") as DebtDirection,
      counterparty: r[2] || "",
      description: r[3] || undefined,
      principalOriginal: parseFloat(r[4]) || 0,
      currencyOriginal: r[5] || "COP",
      interestRate: interestRaw !== null && Number.isFinite(interestRaw) ? interestRaw : null,
      totalInstallments: installmentsRaw !== null && Number.isFinite(installmentsRaw) ? installmentsRaw : null,
      startDate: r[8] || "",
      dueDate: r[9] || null,
      status: (r[10] === "pagada" || r[10] === "cancelada" ? r[10] : "activa") as DebtStatus,
      initialTransactionId: r[11] || undefined,
      createdAt: r[12] || "",
      updatedAt: r[13] || "",
      rowNumber: i + 1,
    });
  }
  return result;
}

export function parseDebtPaymentRows(rows: any[][]): Array<DebtPaymentRecord & { rowNumber: number }> {
  const result: Array<DebtPaymentRecord & { rowNumber: number }> = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    result.push({
      id: r[0],
      debtId: r[1] || "",
      amountOriginal: parseFloat(r[2]) || 0,
      principalPortion: parseFloat(r[3]) || 0,
      interestPortion: parseFloat(r[4]) || 0,
      currencyOriginal: r[5] || "COP",
      sourceId: r[6] || undefined,
      date: r[7] || "",
      note: r[8] || undefined,
      transactionId: r[9] || undefined,
      createdAt: r[10] || "",
      rowNumber: i + 1,
    });
  }
  return result;
}

export function convertDebtAmountOrThrow(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  date: string,
  rateRows: RateRow[]
): number {
  if (fromCurrency === toCurrency) return round2(amount);
  if (fromCurrency !== "COP" && !rateForTarget(rateRows, fromCurrency, date)) {
    throw new Error(
      `No hay tasa de cambio para ${fromCurrency} el día ${date}. Actualiza las tasas en Configuración.`
    );
  }
  if (toCurrency !== "COP" && !rateForTarget(rateRows, toCurrency, date)) {
    throw new Error(
      `No hay tasa de cambio para ${toCurrency} el día ${date}. Actualiza las tasas en Configuración.`
    );
  }
  return convertAmountToBase(amount, fromCurrency, toCurrency, date, rateRows);
}

export function serverLocalToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
