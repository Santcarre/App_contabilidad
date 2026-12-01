import { describe, expect, it, vi } from "vitest";
import { needsTransferIdHeader } from "@/lib/sheets-migration";
import { invalidateBudgetQueries } from "@/hooks/use-budgets";
import {
  budgetPeriodKey,
  budgetPeriodRange,
  buildBudgetVsActual,
  buildCategoryMonthlyTrend,
  buildSavingsRateTrend,
  buildSourceBreakdown,
  buildWeekdaySpending,
  excludeTransfers,
  periodRange,
  previousPeriodDate,
  shiftDate,
  summarizeRange,
  summarizeWithPrevPeriod,
  type RawBudgetRow,
  type ReportTransaction,
} from "@/lib/reports";

function tx(partial: Partial<ReportTransaction> = {}): ReportTransaction {
  return {
    id: "t1",
    type: "gasto",
    amountBase: 1000,
    amountOriginal: 1000,
    currencyOriginal: "COP",
    date: "2026-08-15",
    categoryId: "c1",
    categoryName: "Mercado",
    categoryColor: "emerald-500",
    sourceId: "s1",
    sourceName: "Efectivo",
    ...partial,
  };
}

describe("periodRange", () => {
  it("día: rango del propio día", () => {
    expect(periodRange("day", "2026-08-15")).toEqual({ start: "2026-08-15", end: "2026-08-15" });
  });

  it("semana: lunes a domingo (sábado 2026-08-15 → semana del 10 al 16)", () => {
    expect(periodRange("week", "2026-08-15")).toEqual({ start: "2026-08-10", end: "2026-08-16" });
  });

  it("semana: lunes es inicio de su propia semana", () => {
    expect(periodRange("week", "2026-08-10").start).toBe("2026-08-10");
  });

  it("mes: primer y último día del mes", () => {
    expect(periodRange("month", "2026-02-10")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });
});

describe("shiftDate y previousPeriodDate", () => {
  it("shiftDate cruza el año", () => {
    expect(shiftDate("2026-01-02", -3)).toBe("2025-12-30");
  });

  it("período anterior: día = ayer, semana = hace 7 días, mes = mismo día del mes anterior", () => {
    expect(previousPeriodDate("day", "2026-08-15")).toBe("2026-08-14");
    expect(previousPeriodDate("week", "2026-08-15")).toBe("2026-08-08");
    expect(previousPeriodDate("month", "2026-08-15")).toBe("2026-07-01");
  });
});

describe("summarizeRange", () => {
  it("incluye los límites del rango y excluye lo de fuera", () => {
    const result = summarizeRange(
      [
        tx({ id: "a", amountBase: 100, type: "ingreso", date: "2026-08-10" }),
        tx({ id: "b", amountBase: 50, type: "gasto", date: "2026-08-16" }),
        tx({ id: "c", amountBase: 25, type: "gasto", date: "2026-08-09" }),
        tx({ id: "d", amountBase: 75, type: "ingreso", date: "2026-08-17" }),
      ],
      "2026-08-10",
      "2026-08-16"
    );
    expect(result).toEqual({ income: 100, expense: 50, balance: 50 });
  });
});

describe("summarizeWithPrevPeriod", () => {
  it("día: compara con ayer", () => {
    const summary = summarizeWithPrevPeriod(
      [
        tx({ type: "ingreso", amountBase: 200, date: "2026-08-15" }),
        tx({ type: "gasto", amountBase: 50, date: "2026-08-15" }),
        tx({ type: "ingreso", amountBase: 100, date: "2026-08-14" }),
      ],
      "day",
      "2026-08-15"
    );
    expect(summary.income).toBe(200);
    expect(summary.expense).toBe(50);
    expect(summary.balance).toBe(150);
    expect(summary.prevIncome).toBe(100);
  });

  it("semana: compara con la semana anterior completa", () => {
    const summary = summarizeWithPrevPeriod(
      [
        tx({ type: "gasto", amountBase: 60, date: "2026-08-13" }),
        tx({ type: "gasto", amountBase: 40, date: "2026-08-08" }),
        tx({ type: "gasto", amountBase: 20, date: "2026-08-05" }),
      ],
      "week",
      "2026-08-15"
    );
    expect(summary.expense).toBe(60);
    expect(summary.prevExpense).toBe(60);
  });

  it("mes: compara con el mes anterior", () => {
    const summary = summarizeWithPrevPeriod(
      [
        tx({ type: "ingreso", amountBase: 500, date: "2026-08-15" }),
        tx({ type: "ingreso", amountBase: 300, date: "2026-07-20" }),
      ],
      "month",
      "2026-08-15"
    );
    expect(summary.income).toBe(500);
    expect(summary.prevIncome).toBe(300);
  });
});
describe("buildSourceBreakdown", () => {
  it("usa el color de cada fuente (sin repetir el gris por defecto)", () => {
    
    const items = buildSourceBreakdown(
      [
        tx({ sourceId: "s1", sourceName: "Efectivo", sourceColor: "amber-500" }),
        tx({ id: "t2", sourceId: "s2", sourceName: "Nequi", sourceColor: "violet-500", amountBase: 500 }),
      ],
      "2026-08",
      "gasto"
    );
    expect(items).toHaveLength(2);
    expect(items[0].color).toBe("amber-500");
    expect(items[1].color).toBe("violet-500");
  });

  it("cae al gris por defecto cuando no hay color de fuente", () => {
    
    const items = buildSourceBreakdown([tx({ sourceColor: undefined })], "2026-08", "gasto");
    expect(items[0].color).toBe("#64748b");
  });
});

describe("budgetPeriodKey y budgetPeriodRange", () => {
  it("dia: clave = fecha, rango de un día", () => {
    expect(budgetPeriodKey("dia", "2026-08-15")).toBe("2026-08-15");
    expect(budgetPeriodRange("dia", "2026-08-15")).toEqual({ start: "2026-08-15", end: "2026-08-15" });
  });

  it("semana: clave = lunes de la semana, rango lunes-domingo", () => {
    expect(budgetPeriodKey("semana", "2026-08-15")).toBe("2026-08-10");
    expect(budgetPeriodRange("semana", "2026-08-15")).toEqual({ start: "2026-08-10", end: "2026-08-16" });
  });

  it("mes: clave = YYYY-MM, rango del mes completo", () => {
    expect(budgetPeriodKey("mes", "2026-08-15")).toBe("2026-08");
    expect(budgetPeriodRange("mes", "2026-08-15")).toEqual({ start: "2026-08-01", end: "2026-08-31" });
  });
});

describe("excludeTransfers", () => {
  it("descarta transacciones con transferId y conserva gastos/ingresos normales", () => {
    const res = excludeTransfers([
      tx({ id: "a" }),
      tx({ id: "b", transferId: "lnk1::s2::out" }),
      tx({ id: "c", type: "ingreso", transferId: "lnk1::s1::in" }),
    ]);
    expect(res.map((t) => t.id)).toEqual(["a"]);
  });
});

describe("buildSavingsRateTrend", () => {
  it("calcula tasa positiva, negativa y null cuando income === 0", () => {
    const res = buildSavingsRateTrend([
      { month: "2026-06", income: 2000, expense: 1500, balance: 500 },
      { month: "2026-07", income: 1000, expense: 1400, balance: -400 },
      { month: "2026-08", income: 0, expense: 300, balance: -300 },
    ]);
    expect(res[0]).toEqual({ month: "2026-06", income: 2000, expense: 1500, saved: 500, savingsRate: 25 });
    expect(res[1].savingsRate).toBe(-40);
    expect(res[2].savingsRate).toBeNull();
  });
});

describe("buildWeekdaySpending", () => {
  it("agrupa gastos del mes de Lunes (0) a Domingo (6) en fecha local sin desfase UTC", () => {
    const res = buildWeekdaySpending(
      [
        tx({ id: "1", type: "gasto", amountBase: 100, date: "2026-08-03" }),
        tx({ id: "2", type: "gasto", amountBase: 200, date: "2026-08-10" }),
        tx({ id: "3", type: "gasto", amountBase: 50, date: "2026-08-09" }),
        tx({ id: "4", type: "ingreso", amountBase: 999, date: "2026-08-03" }),
        tx({ id: "5", type: "gasto", amountBase: 500, date: "2026-07-06" }),
      ],
      "2026-08"
    );
    expect(res).toHaveLength(7);
    expect(res[0]).toEqual({ dayIndex: 0, label: "Lun", total: 300, count: 2, average: 150 });
    expect(res[6]).toEqual({ dayIndex: 6, label: "Dom", total: 50, count: 1, average: 50 });
    expect(res[2]).toEqual({ dayIndex: 2, label: "Mié", total: 0, count: 0, average: 0 });
  });
});

describe("buildCategoryMonthlyTrend", () => {
  it("selecciona Top 5 categorías y agrupa el resto en 'otros'", () => {
    const txs = [
      ...["c1", "c2", "c3", "c4", "c5", "c6", "c7"].map((id, i) =>
        tx({ id, categoryId: id, categoryName: `Cat ${i + 1}`, amountBase: (7 - i) * 100, date: "2026-08-05" })
      ),
      tx({ id: "prev", categoryId: "c1", categoryName: "Cat 1", amountBase: 50, date: "2026-07-05" }),
    ];
    const res = buildCategoryMonthlyTrend(txs, "2026-08", "gasto", 5);
    expect(res.series.map((s) => s.id)).toEqual(["c1", "c2", "c3", "c4", "c5", "otros"]);
    expect(res.points).toHaveLength(2);
    expect(res.points[0]).toMatchObject({ month: "2026-07", c1: 50, otros: 0 });
    expect(res.points[1]).toMatchObject({ month: "2026-08", c1: 700, otros: 300 });
  });

  it("omite 'otros' cuando hay 5 o menos categorías", () => {
    const res = buildCategoryMonthlyTrend([tx({ categoryId: "c1", date: "2026-08-01" })], "2026-08", "gasto", 5);
    expect(res.series.map((s) => s.id)).toEqual(["c1"]);
  });
});

describe("buildBudgetVsActual", () => {
  it("resuelve categorías con $0 gastado, convierte moneda, clasifica estados y ordena por % desc", () => {
    const categories = new Map([
      ["c1", { name: "Mercado", color: "emerald-500" }],
      ["c2", { name: "Ocio", color: "purple-500" }],
      ["c3", { name: "Salud", color: "red-500" }],
    ]);
    const budgets: RawBudgetRow[] = [
      { id: "b1", categoryId: "c1", limitAmount: 1000, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b2", categoryId: "c2", limitAmount: 500, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b3", categoryId: "c3", limitAmount: 300, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b-other", categoryId: "c1", limitAmount: 200, periodKey: "2026-08-10", currencyBase: "COP", periodo: "semana" },
    ];
    const txs = [
      tx({ categoryId: "c1", amountBase: 850, date: "2026-08-10" }),
      tx({ categoryId: "c2", amountBase: 600, date: "2026-08-12" }),
      tx({ categoryId: "c1", amountBase: 500, date: "2026-08-12", transferId: "lnk::s2::out" }),
    ];
    const res = buildBudgetVsActual(budgets, excludeTransfers(txs), categories, "2026-08", "COP", []);
    expect(res.map((r) => [r.id, r.status, r.percentage, r.spent])).toEqual([
      ["b2", "exceeded", 120, 600],
      ["b1", "warning", 85, 850],
      ["b3", "ok", 0, 0],
    ]);
  });

  it("maneja limitAmount === 0 sin NaN ni Infinity", () => {
    const categories = new Map([["c1", { name: "Mercado", color: "emerald-500" }]]);
    const res = buildBudgetVsActual(
      [{ id: "b0", categoryId: "c1", limitAmount: 0, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" }],
      [tx({ categoryId: "c1", amountBase: 100, date: "2026-08-05" })],
      categories,
      "2026-08",
      "COP",
      []
    );
    expect(Number.isFinite(res[0].percentage)).toBe(true);
    expect(res[0].percentage).toBe(0);
  });
});

describe("needsTransferIdHeader", () => {
  it("detecta cuando falta el encabezado TransferId en columna N sin lectura extra", () => {
    expect(needsTransferIdHeader([["id", "type", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"]])).toBe(true);
    expect(
      needsTransferIdHeader([["id", "type", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "TransferId"]])
    ).toBe(false);
    expect(needsTransferIdHeader([])).toBe(false);
  });
});

describe("invalidateBudgetQueries", () => {
  it("invalida tanto budgets como reports al mutar un presupuesto", () => {
    const invalidateQueries = vi.fn();
    invalidateBudgetQueries({ invalidateQueries });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["budgets"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["reports"] });
  });
});
