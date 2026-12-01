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

export function parseSheetNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  if (v === undefined || v === null) return NaN;
  const cleaned = String(v).trim().replace(/[^\d.,-]/g, "");
  if (!cleaned) return NaN;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      return parseFloat(cleaned.replace(/\./g, "").replace(",", "."));
    }
    return parseFloat(cleaned.replace(/,/g, ""));
  }
  if (hasComma) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount > 1) return parseFloat(cleaned.replace(/,/g, ""));
    return parseFloat(cleaned.replace(",", "."));
  }
  if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1) return parseFloat(cleaned.replace(/\./g, ""));
    return parseFloat(cleaned);
  }
  return parseFloat(cleaned);
}

export function parseDebtRows(rows: any[][]): Array<DebtRecord & { rowNumber: number }> {
  const result: Array<DebtRecord & { rowNumber: number }> = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const interestRaw = r[6] !== undefined && r[6] !== "" ? parseSheetNumber(r[6]) : null;
    const installmentsRaw = r[7] !== undefined && r[7] !== "" ? parseInt(String(r[7]), 10) : null;
    const principalParsed = parseSheetNumber(r[4]);
    result.push({
      id: r[0],
      direction: (r[1] === "me_deben" ? "me_deben" : "debo") as DebtDirection,
      counterparty: r[2] || "",
      description: r[3] || undefined,
      principalOriginal: Number.isFinite(principalParsed) ? principalParsed : 0,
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
    const amountParsed = parseSheetNumber(r[2]);
    const principalParsed = parseSheetNumber(r[3]);
    const interestParsed = parseSheetNumber(r[4]);
    result.push({
      id: r[0],
      debtId: r[1] || "",
      amountOriginal: Number.isFinite(amountParsed) ? amountParsed : 0,
      principalPortion: Number.isFinite(principalParsed) ? principalParsed : 0,
      interestPortion: Number.isFinite(interestParsed) ? interestParsed : 0,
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
