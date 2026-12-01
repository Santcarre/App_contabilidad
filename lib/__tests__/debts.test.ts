import { describe, expect, it, vi } from "vitest";
import {
  computeDebtSummary,
  computeDueStatus,
  computeNetWorth,
  countDueAlertsByDirection,
  sortDebtsByUrgency,
  suggestPaymentBreakdown,
  summarizeDebts,
  type DebtPaymentRecord,
  type DebtRecord,
} from "@/lib/debts";
import type { RateRow } from "@/lib/currency";
import {
  convertDebtAmountOrThrow,
  parseDebtPaymentRows,
  parseDebtRows,
  parseSheetNumber,
} from "@/lib/debts-sheets";
import { invalidateDebtQueries } from "@/hooks/use-debts";

const TODAY = "2026-08-15";

function debt(partial: Partial<DebtRecord> = {}): DebtRecord {
  return {
    id: "d1",
    direction: "debo",
    counterparty: "Bancolombia",
    description: "Préstamo moto",
    principalOriginal: 1000000,
    currencyOriginal: "COP",
    interestRate: 2,
    totalInstallments: 10,
    startDate: "2026-01-01",
    dueDate: "2026-10-01",
    status: "activa",
    createdAt: "2026-01-01T10:00:00Z",
    updatedAt: "2026-01-01T10:00:00Z",
    ...partial,
  };
}

function payment(partial: Partial<DebtPaymentRecord> = {}): DebtPaymentRecord {
  return {
    id: "p1",
    debtId: "d1",
    amountOriginal: 120000,
    principalPortion: 100000,
    interestPortion: 20000,
    currencyOriginal: "COP",
    date: "2026-08-01",
    createdAt: "2026-08-01T10:00:00Z",
    ...partial,
  };
}

describe("computeDueStatus", () => {
  it("clasifica vencida, proxima (0..7 días), al_dia (>7), sin_fecha, pagada y cancelada en fecha local", () => {
    expect(computeDueStatus({ status: "activa", dueDate: "2026-08-14" }, 500, TODAY)).toEqual({
      dueStatus: "vencida",
      daysUntilDue: -1,
    });
    expect(computeDueStatus({ status: "activa", dueDate: "2026-08-15" }, 500, TODAY)).toEqual({
      dueStatus: "proxima",
      daysUntilDue: 0,
    });
    expect(computeDueStatus({ status: "activa", dueDate: "2026-08-22" }, 500, TODAY)).toEqual({
      dueStatus: "proxima",
      daysUntilDue: 7,
    });
    expect(computeDueStatus({ status: "activa", dueDate: "2026-08-23" }, 500, TODAY)).toEqual({
      dueStatus: "al_dia",
      daysUntilDue: 8,
    });
    expect(computeDueStatus({ status: "activa", dueDate: null }, 500, TODAY)).toEqual({
      dueStatus: "sin_fecha",
      daysUntilDue: null,
    });
    expect(computeDueStatus({ status: "activa", dueDate: "2026-08-10" }, 0, TODAY)).toEqual({
      dueStatus: "pagada",
      daysUntilDue: null,
    });
    expect(computeDueStatus({ status: "cancelada", dueDate: "2026-08-10" }, 500, TODAY)).toEqual({
      dueStatus: "cancelada",
      daysUntilDue: null,
    });
  });
});

describe("computeDebtSummary", () => {
  it("calcula saldo pendiente, progreso, cuotas e intereses; pagos solo-interés no reducen capital", () => {
    const summary = computeDebtSummary(
      debt({ principalOriginal: 1000000 }),
      [
        payment({ id: "p1", principalPortion: 250000, interestPortion: 20000, amountOriginal: 270000 }),
        payment({ id: "p2", principalPortion: 0, interestPortion: 15000, amountOriginal: 15000 }),
      ],
      "COP",
      [],
      TODAY
    );
    expect(summary.paidPrincipal).toBe(250000);
    expect(summary.paidInterest).toBe(35000);
    expect(summary.remainingPrincipal).toBe(750000);
    expect(summary.progressPct).toBe(25);
    expect(summary.paidInstallments).toBe(2);
  });

  it("convierte deudas en USD a moneda base COP usando tasas de cambio", () => {
    const rates: RateRow[] = [{ baseCurrency: "COP", targetCurrency: "USD", rate: 4000, source: "auto", date: TODAY }];
    const summary = computeDebtSummary(
      debt({ principalOriginal: 100, currencyOriginal: "USD" }),
      [payment({ principalPortion: 25, interestPortion: 5, amountOriginal: 30, currencyOriginal: "USD" })],
      "COP",
      rates,
      TODAY
    );
    expect(summary.principalBase).toBe(400000);
    expect(summary.remainingBase).toBe(300000);
    expect(summary.paidInterestBase).toBe(20000);
  });
});

describe("suggestPaymentBreakdown", () => {
  it("sugiere interés mensual y capital por cuotas restantes sin superar saldo pendiente", () => {
    expect(
      suggestPaymentBreakdown({
        remainingPrincipal: 800000,
        interestRate: 2.5,
        totalInstallments: 10,
        paidInstallments: 2,
      })
    ).toEqual({ suggestedPrincipal: 100000, suggestedInterest: 20000 });

    expect(
      suggestPaymentBreakdown({
        remainingPrincipal: 333.33,
        interestRate: null,
        totalInstallments: null,
        paidInstallments: 0,
      })
    ).toEqual({ suggestedPrincipal: null, suggestedInterest: 0 });
  });
});

describe("summarizeDebts, sortDebtsByUrgency y computeNetWorth", () => {
  it("ordena por urgencia y calcula patrimonio neto ignorando pagadas/canceladas y soportando billeteras negativas", () => {
    const items = [
      computeDebtSummary(debt({ id: "ok", direction: "debo", dueDate: "2026-09-20", principalOriginal: 500 }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "venc", direction: "debo", dueDate: "2026-08-10", principalOriginal: 300 }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "cob", direction: "me_deben", dueDate: "2026-08-18", principalOriginal: 400 }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "pag", direction: "debo", status: "pagada", principalOriginal: 9999 }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "can", direction: "me_deben", status: "cancelada", principalOriginal: 8888 }), [], "COP", [], TODAY),
    ];
    expect(sortDebtsByUrgency(items).map((d) => d.id)).toEqual(["venc", "cob", "ok", "pag", "can"]);
    expect(summarizeDebts(items)).toEqual({
      totalPayable: 800,
      totalReceivable: 400,
      netDebts: -400,
      activeCount: 3,
      overdueCount: 1,
      dueSoonCount: 1,
    });
    expect(computeNetWorth(-200, items)).toEqual({
      walletsTotal: -200,
      receivableTotal: 400,
      payableTotal: 800,
      netWorth: -600,
    });
  });
});

describe("convertDebtAmountOrThrow", () => {
  it("lanza error claro si falta la tasa de cambio y convierte cuando existe", () => {
    expect(() => convertDebtAmountOrThrow(50, "USD", "COP", TODAY, [])).toThrow(/No hay tasa de cambio para USD/);
    const rates: RateRow[] = [{ baseCurrency: "COP", targetCurrency: "USD", rate: 4000, source: "auto", date: TODAY }];
    expect(convertDebtAmountOrThrow(50, "USD", "COP", TODAY, rates)).toBe(200000);
    expect(convertDebtAmountOrThrow(50, "COP", "COP", TODAY, [])).toBe(50);
  });
});

describe("invalidateDebtQueries", () => {
  it("invalida debts, transactions, billeteras y reports al mutar deudas o abonos", () => {
    const invalidateQueries = vi.fn();
    invalidateDebtQueries({ invalidateQueries });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["debts"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["transactions"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["billeteras"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["reports"] });
  });
});

describe("parseSheetNumber y parsers de filas es-CO / en-US", () => {
  it("parsea decimales con coma (es-CO), punto (en-US) y miles sin truncar centavos ni tasas", () => {
    expect(parseSheetNumber("333,33")).toBe(333.33);
    expect(parseSheetNumber("1,5")).toBe(1.5);
    expect(parseSheetNumber("1.000,50")).toBe(1000.5);
    expect(parseSheetNumber("1.000.000")).toBe(1000000);
    expect(parseSheetNumber("333.33")).toBe(333.33);
    expect(parseSheetNumber("1,000.50")).toBe(1000.5);
    expect(parseSheetNumber("1,000,000")).toBe(1000000);
    expect(parseSheetNumber(250.75)).toBe(250.75);
  });

  it("parseDebtRows y parseDebtPaymentRows conservan decimales es-CO de Google Sheets", () => {
    const [d] = parseDebtRows([
      ["id"],
      ["d1", "debo", "Banco", "Moto", "333,33", "USD", "1,5", "3", "2026-01-01", "2026-09-01", "activa", "", "", ""],
    ]);
    expect(d.principalOriginal).toBe(333.33);
    expect(d.interestRate).toBe(1.5);

    const [p] = parseDebtPaymentRows([
      ["id"],
      ["p1", "d1", "115,83", "111,11", "4,72", "USD", "s1", "2026-08-01", "", "tx1", ""],
    ]);
    expect(p.amountOriginal).toBe(115.83);
    expect(p.principalPortion).toBe(111.11);
    expect(p.interestPortion).toBe(4.72);
  });
});

describe("countDueAlertsByDirection", () => {
  it("separa alertas vencidas y por vencer por dirección (debo vs me_deben)", () => {
    const items = [
      computeDebtSummary(debt({ id: "d-ok", direction: "debo", dueDate: "2026-09-30" }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "c-venc", direction: "me_deben", dueDate: "2026-08-10" }), [], "COP", [], TODAY),
      computeDebtSummary(debt({ id: "c-prox", direction: "me_deben", dueDate: "2026-08-18" }), [], "COP", [], TODAY),
    ];
    expect(countDueAlertsByDirection(items, "debo")).toEqual({ overdueCount: 0, dueSoonCount: 0 });
    expect(countDueAlertsByDirection(items, "me_deben")).toEqual({ overdueCount: 1, dueSoonCount: 1 });
  });
});
