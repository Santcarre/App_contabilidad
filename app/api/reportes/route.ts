import { NextRequest, NextResponse } from "next/server";
import { getSpreadsheetId, getAccessToken } from "@/lib/get-spreadsheet-id";
import { SheetsClient } from "@/lib/google-sheets";
import {
  buildBudgetVsActual,
  buildCategoryBreakdown,
  buildCategoryMonthlyTrend,
  buildDailyBalance,
  buildFullTrend,
  buildSavingsRateTrend,
  buildSourceBreakdown,
  buildWeekdaySpending,
  excludeTransfers,
  summarizeWithPrev,
  summarizeWithPrevPeriod,
  type BudgetPeriod,
  type Period,
  type RawBudgetRow,
  type ReportTransaction,
} from "@/lib/reports";
import { computeWallets, type WalletSource, type WalletTransaction } from "@/lib/wallets";
import { computeDebtSummary, computeNetWorth, type DebtPaymentRecord } from "@/lib/debts";
import { parseDebtPaymentRows, parseDebtRows } from "@/lib/debts-sheets";
import { convertAmountToBase, parseStoredRate, type RateRow } from "@/lib/currency";
import { ensureDebtsSheets, needsTransferIdHeader } from "@/lib/sheets-migration";

export const dynamic = "force-dynamic";

function serverToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getConfigFromRows(res: any[][]): Record<string, any> {
  const config: Record<string, any> = {};
  for (const row of res) {
    if (!row[0] || row[0] === "key") continue;
    try {
      config[row[0]] = JSON.parse(row[1]);
    } catch {
      config[row[0]] = row[1];
    }
  }
  return config;
}

export async function GET(request: NextRequest) {
  try {
    const month = request.nextUrl.searchParams.get("month") ?? serverToday().slice(0, 7);
    const typeParam = request.nextUrl.searchParams.get("type");
    const type = typeParam === "ingreso" ? "ingreso" : "gasto";

    const periodParam = request.nextUrl.searchParams.get("period");
    const period: Period = periodParam === "day" || periodParam === "week" ? periodParam : "month";
    const todayParam = request.nextUrl.searchParams.get("today");
    const today = todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam) ? todayParam : serverToday();
    const dateParam = request.nextUrl.searchParams.get("date");
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: "month debe ser YYYY-MM" }, { status: 400 });
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const batch = await sheets.batchGet([
      "Transacciones!A:N",
      "Categorias!A:H",
      "Fuentes!A:H",
      "Configuracion!A:C",
      "TasasCambio!A:F",
      "Presupuestos!A:I",
      "Deudas!A:N",
      "AbonosDeuda!A:K",
    ]);

    const rawTxTable = batch["Transacciones!A:N"] ?? [];
    if (needsTransferIdHeader(rawTxTable)) {
      await sheets.update("Transacciones!N1", [["TransferId"]]).catch(() => {});
    }

    const config = getConfigFromRows(batch["Configuracion!A:C"] ?? []);
    const currencyBase = config.currencyBase || "COP";

    const rateRows: RateRow[] = (batch["TasasCambio!A:F"] ?? [])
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

    const txRows = (batch["Transacciones!A:N"] ?? []).slice(1).filter((r) => r[0]);
    const catRows = batch["Categorias!A:H"] ?? [];
    const srcRows = batch["Fuentes!A:H"] ?? [];
    const budgetRows = batch["Presupuestos!A:I"] ?? [];

    const categories = new Map<string, { name: string; color: string }>();
    for (const r of catRows.slice(1)) {
      if (r[0]) categories.set(r[0], { name: r[1], color: r[4] ?? "#64748b" });
    }

    const sourcesMap = new Map<string, { name: string; color: string }>();
    const walletSources: WalletSource[] = [];
    for (const r of srcRows.slice(1)) {
      if (!r[0]) continue;
      sourcesMap.set(r[0], { name: r[1], color: r[4] ?? "#64748b" });
      walletSources.push({
        id: r[0],
        name: r[1],
        type: r[2],
        icon: r[3],
        color: r[4] ?? "#64748b",
        initialBalance: parseFloat(r[5]) || 0,
        active: r[6] === "TRUE",
      });
    }

    const allTransactions: ReportTransaction[] = [];
    const walletTransactions: WalletTransaction[] = [];

    for (const row of txRows) {
      const categoryId = row[6];
      const sourceId = row[7];
      const cat = categories.get(categoryId);
      const src = sourcesMap.get(sourceId);
      const txBase = row[5] || "COP";
      const txDate = row[8] || today;
      const txType: "gasto" | "ingreso" = row[1] === "ingreso" ? "ingreso" : "gasto";
      const amountOriginal = parseFloat(row[2]) || 0;
      const currencyOriginal = row[3] || "COP";
      const transferId = row[13] || undefined;

      allTransactions.push({
        id: row[0],
        type: txType,
        amountBase: convertAmountToBase(parseFloat(row[4]) || 0, txBase, currencyBase, txDate, rateRows),
        amountOriginal,
        currencyOriginal,
        date: txDate,
        categoryId,
        categoryName: cat?.name ?? "Sin categoría",
        categoryColor: cat?.color ?? "#64748b",
        sourceId,
        sourceName: src?.name ?? "Sin fuente",
        sourceColor: src?.color,
        note: row[9] || undefined,
        transferId,
      });

      if (sourceId) {
        walletTransactions.push({
          id: row[0],
          type: txType,
          amountOriginal,
          currencyOriginal,
          amountBase: 0,
          date: txDate,
          sourceId,
          categoryName: cat?.name,
          note: row[9] || undefined,
          transferId,
        });
      }
    }

    const rawBudgets: RawBudgetRow[] = budgetRows
      .slice(1)
      .filter((r) => r[0])
      .map((r) => ({
        id: r[0],
        categoryId: r[1],
        limitAmount: parseFloat(r[2]) || 0,
        periodKey: r[3] || "",
        currencyBase: r[7] || "COP",
        periodo: ((r[8] as BudgetPeriod) || "mes"),
      }));

    // Excluir transferencias entre billeteras de ingresos/gastos/ahorro/desgloses,
    // manteniéndolas en computeWallets para reflejar el saldo real por billetera.
    const reportTransactions = excludeTransfers(allTransactions);

    const summary =
      period === "month"
        ? summarizeWithPrev(reportTransactions, month)
        : summarizeWithPrevPeriod(reportTransactions, period, date);
    const trend = buildFullTrend(reportTransactions, month);
    const categoryBreakdown = buildCategoryBreakdown(reportTransactions, month, type);
    const sourceBreakdown = buildSourceBreakdown(reportTransactions, month, "gasto");
    const dailyBalance = buildDailyBalance(reportTransactions, month);
    const savingsRateTrend = buildSavingsRateTrend(trend);
    const weekdaySpending = buildWeekdaySpending(reportTransactions, month);
    const categoryMonthlyTrend = buildCategoryMonthlyTrend(reportTransactions, month, type);
    const budgetVsActual = buildBudgetVsActual(rawBudgets, reportTransactions, categories, month, currencyBase, rateRows);
    const walletBalances = computeWallets(walletSources, walletTransactions, currencyBase, rateRows, today).map((w) => ({
      id: w.id,
      name: w.name,
      type: w.type,
      icon: w.icon,
      color: w.color,
      balance: w.balance,
    }));

    const debtRows = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const paymentRows = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []);
    const paymentsByDebt = new Map<string, DebtPaymentRecord[]>();
    for (const p of paymentRows) {
      const list = paymentsByDebt.get(p.debtId) ?? [];
      list.push(p);
      paymentsByDebt.set(p.debtId, list);
    }
    const debtSummaries = debtRows.map(({ rowNumber: _rn, ...d }) =>
      computeDebtSummary(d, paymentsByDebt.get(d.id) ?? [], currencyBase, rateRows, today)
    );
    const walletsTotal = walletBalances.reduce((acc, w) => acc + w.balance, 0);
    const netWorth = computeNetWorth(walletsTotal, debtSummaries);

    return NextResponse.json({
      currencyBase,
      summary,
      trend,
      categoryBreakdown,
      sourceBreakdown,
      dailyBalance,
      savingsRateTrend,
      weekdaySpending,
      categoryMonthlyTrend,
      budgetVsActual,
      walletBalances,
      netWorth,
    });
  } catch (error: any) {
    console.error("GET /api/reportes error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}
