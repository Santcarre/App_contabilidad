import { describe, expect, it } from "vitest";
import {
  transactionSchema,
  categorySchema,
  sourceSchema,
  budgetSchema,
  recurringSchema,
  configSchema,
  transferSchema,
  debtSchema,
  debtPaymentSchema,
} from "@/lib/validation";

const uuid = "123e4567-e89b-12d3-a456-426614174000";

describe("transactionSchema", () => {
  it("acepta una transacción válida", () => {
    const res = transactionSchema.safeParse({
      type: "gasto",
      amountOriginal: 50000.5,
      currencyOriginal: "COP",
      categoryId: uuid,
      sourceId: uuid,
      date: "2026-08-13",
    });
    expect(res.success).toBe(true);
  });

  it("rechaza monto 0 o negativo", () => {
    expect(transactionSchema.safeParse({
      type: "gasto", amountOriginal: 0, currencyOriginal: "COP",
      categoryId: uuid, sourceId: uuid, date: "2026-08-13",
    }).success).toBe(false);
    expect(transactionSchema.safeParse({
      type: "gasto", amountOriginal: -5, currencyOriginal: "COP",
      categoryId: uuid, sourceId: uuid, date: "2026-08-13",
    }).success).toBe(false);
  });

  it("rechaza moneda no soportada y fecha mal formada", () => {
    expect(transactionSchema.safeParse({
      type: "gasto", amountOriginal: 100, currencyOriginal: "MXN",
      categoryId: uuid, sourceId: uuid, date: "2026-08-13",
    }).success).toBe(false);
    expect(transactionSchema.safeParse({
      type: "gasto", amountOriginal: 100, currencyOriginal: "COP",
      categoryId: uuid, sourceId: uuid, date: "13/08/2026",
    }).success).toBe(false);
  });

  it("rechaza ids que no son UUID", () => {
    expect(transactionSchema.safeParse({
      type: "gasto", amountOriginal: 100, currencyOriginal: "COP",
      categoryId: "no-uuid", sourceId: uuid, date: "2026-08-13",
    }).success).toBe(false);
  });
});

describe("categorySchema / sourceSchema", () => {
  it("valida colores en formato tailwind (nombre-número)", () => {
    expect(categorySchema.safeParse({ name: "Mercado", type: "gasto", icon: "cart", color: "emerald-500" }).success).toBe(true);
    expect(categorySchema.safeParse({ name: "Mercado", type: "gasto", icon: "cart", color: "#ff0000" }).success).toBe(false);
    expect(sourceSchema.safeParse({ name: "Bancolombia", type: "banco", icon: "building", color: "blue-500" }).success).toBe(true);
  });
});

describe("transferSchema", () => {
  const base = { amountOriginal: 50000, currencyOriginal: "COP", fromSourceId: uuid, toSourceId: uuid, date: "2026-08-15" };
  it("acepta una transferencia válida", () => {
    expect(transferSchema.safeParse(base).success).toBe(true);
  });
  it("permite origen y destino iguales a nivel de esquema (la ruta lo rechaza)", () => {
    expect(transferSchema.safeParse({ ...base, fromSourceId: uuid, toSourceId: uuid }).success).toBe(true);
  });
  it("rechaza montos no positivos", () => {
    expect(transferSchema.safeParse({ ...base, amountOriginal: 0 }).success).toBe(false);
  });
  it("rechaza fecha inválida", () => {
    expect(transferSchema.safeParse({ ...base, date: "15-08-2026" }).success).toBe(false);
  });
});

describe("budgetSchema", () => {
  it("valida periodo y fecha, y límite positivo", () => {
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 500000, periodo: "mes", fecha: "2026-08-15" }).success).toBe(true);
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 500000, periodo: "dia", fecha: "2026-08-15" }).success).toBe(true);
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 500000, periodo: "semana", fecha: "2026-08-15" }).success).toBe(true);
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 0, periodo: "mes", fecha: "2026-08-15" }).success).toBe(false);
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 500000, periodo: "mes", fecha: "15-08-2026" }).success).toBe(false);
    expect(budgetSchema.safeParse({ categoryId: uuid, limitAmount: 500000, periodo: "año", fecha: "2026-08-15" }).success).toBe(false);
  });
});

describe("recurringSchema", () => {
  it("acepta nota de descripción opcional", () => {
    const withNote = recurringSchema.safeParse({
      type: "gasto", amountOriginal: 500000, currencyOriginal: "COP",
      categoryId: uuid, sourceId: uuid, frequency: "mensual", dayOfMonth: 1,
      startDate: "2026-08-01", note: "Arriendo",
    });
    expect(withNote.success).toBe(true);
    if (withNote.success) expect(withNote.data.note).toBe("Arriendo");
  });

  it("rechaza día fuera de rango", () => {
    expect(recurringSchema.safeParse({
      type: "gasto", amountOriginal: 100, currencyOriginal: "COP",
      categoryId: uuid, sourceId: uuid, frequency: "mensual", dayOfMonth: 31,
      startDate: "2026-08-01",
    }).success).toBe(false);
  });

  it("aplica defaults (active, alert80, alert100)", () => {
    const res = configSchema.safeParse({ currencyBase: "COP" });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.theme).toBe("system");
      expect(res.data.budgetStrictMode).toBe(false);
      expect(res.data.dateFormat).toBe("DD/MM/YYYY");
    }
    const budget = budgetSchema.safeParse({ categoryId: uuid, limitAmount: 100, periodo: "dia", fecha: "2026-08-15" });
    expect(budget.success).toBe(true);
    if (budget.success) {
      expect(budget.data.alert80).toBe(true);
      expect(budget.data.alert100).toBe(true);
    }
  });
});

describe("debtSchema", () => {
  const base = {
    direction: "debo",
    counterparty: "Bancolombia",
    principalOriginal: 1000000,
    currencyOriginal: "COP",
    startDate: "2026-08-01",
  };

  it("acepta deuda válida con monedas soportadas, cuotas e intereses opcionales", () => {
    expect(
      debtSchema.safeParse({
        ...base,
        currencyOriginal: "MXN",
        interestRate: 1.8,
        totalInstallments: 12,
        dueDate: "2026-12-01",
      }).success
    ).toBe(true);
    expect(debtSchema.safeParse({ ...base, affectWallet: true, sourceId: uuid }).success).toBe(true);
  });

  it("rechaza dueDate anterior a startDate, moneda desconocida y affectWallet sin sourceId", () => {
    expect(debtSchema.safeParse({ ...base, dueDate: "2026-07-15" }).success).toBe(false);
    expect(debtSchema.safeParse({ ...base, affectWallet: true }).success).toBe(false);
    expect(debtSchema.safeParse({ ...base, currencyOriginal: "ZZZ" }).success).toBe(false);
  });
});

describe("debtPaymentSchema", () => {
  const base = {
    debtId: uuid,
    principalPortion: 100000,
    interestPortion: 0,
    sourceId: uuid,
    date: "2026-08-15",
  };

  it("acepta abono a capital, solo a intereses o combinado, y abono histórico sin billetera", () => {
    expect(debtPaymentSchema.safeParse(base).success).toBe(true);
    expect(debtPaymentSchema.safeParse({ ...base, principalPortion: 0, interestPortion: 15000 }).success).toBe(true);
    expect(
      debtPaymentSchema.safeParse({
        debtId: uuid,
        principalPortion: 50000,
        interestPortion: 0,
        affectWallet: false,
        date: "2026-08-15",
      }).success
    ).toBe(true);
  });

  it("rechaza abono con capital e interés ambos en 0 o affectWallet true sin sourceId", () => {
    expect(debtPaymentSchema.safeParse({ ...base, principalPortion: 0, interestPortion: 0 }).success).toBe(false);
    expect(
      debtPaymentSchema.safeParse({
        debtId: uuid,
        principalPortion: 50000,
        interestPortion: 0,
        affectWallet: true,
        date: "2026-08-15",
      }).success
    ).toBe(false);
  });
});
