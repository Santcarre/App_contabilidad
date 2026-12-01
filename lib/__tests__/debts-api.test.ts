import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type SheetState = Record<string, any[][]>;

const state: { sheets: SheetState; ops: string[] } = {
  sheets: {},
  ops: [],
};

vi.mock("@/lib/get-spreadsheet-id", () => ({
  getSpreadsheetId: vi.fn().mockResolvedValue("ss-test"),
  getAccessToken: vi.fn().mockResolvedValue("token-test"),
}));

vi.mock("@/lib/sheets-migration", () => ({
  ensureDebtsSheets: vi.fn().mockResolvedValue(undefined),
  ensureTransaccionesTransferId: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/google-sheets", () => {
  class MockSheetsClient {
    async batchGet(ranges: string[]) {
      const out: Record<string, any[][]> = {};
      for (const r of ranges) {
        const sheetName = r.split("!")[0];
        out[r] = (state.sheets[sheetName] ?? []).map((row) => [...row]);
      }
      return out;
    }

    async append(sheetName: string, row: any[]) {
      state.ops.push(`append:${sheetName}`);
      if (!state.sheets[sheetName]) state.sheets[sheetName] = [[]];
      state.sheets[sheetName].push(row);
    }

    async update(range: string, values: any[][]) {
      const sheetName = range.split("!")[0];
      state.ops.push(`update:${range}`);
      const match = range.match(/![A-Z]+(\d+)/);
      if (match && state.sheets[sheetName]) {
        const rowIndex = parseInt(match[1], 10) - 1;
        state.sheets[sheetName][rowIndex] = values[0];
      }
    }

    async batchUpdate(updates: Array<{ range: string; values: any[][] }>) {
      for (const u of updates) {
        state.ops.push(`batchUpdate:${u.range}`);
        const [sheetName, cell] = u.range.split("!");
        const colMatch = cell.match(/^([A-Z]+)(\d+)$/);
        if (colMatch && state.sheets[sheetName]) {
          const colIdx = colMatch[1].charCodeAt(0) - 65;
          const rowIdx = parseInt(colMatch[2], 10) - 1;
          if (state.sheets[sheetName][rowIdx]) {
            state.sheets[sheetName][rowIdx][colIdx] = u.values[0][0];
          }
        }
      }
    }

    async deleteRows(sheetName: string, rowNumber: number) {
      state.ops.push(`deleteRows:${sheetName}:${rowNumber}`);
      if (state.sheets[sheetName]) {
        state.sheets[sheetName].splice(rowNumber - 1, 1);
      }
    }
  }
  return { SheetsClient: MockSheetsClient };
});

import {
  DELETE as deleteDebt,
  POST as postDebt,
  PUT as putDebt,
} from "@/app/api/deudas/route";
import {
  DELETE as deletePayment,
  POST as postPayment,
} from "@/app/api/deudas/abonos/route";

const SRC_ID = "22222222-2222-4222-8222-222222222221";
const DEBT_ID = "33333333-3333-4333-8333-333333333301";
const PAY_ID = "44444444-4444-4444-8444-444444444401";
const TX_ID = "55555555-5555-4555-8555-555555555501";

function jsonReq(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  state.ops = [];
  state.sheets = {
    Configuracion: [["key", "value"], ["currencyBase", '"COP"']],
    TasasCambio: [["base", "target", "rate", "source", "date", "fetchedAt"]],
    Fuentes: [
      ["id", "name", "type", "icon", "color", "initialBalance", "active", "isDefault"],
      [SRC_ID, "Efectivo", "efectivo", "wallet", "amber-500", "100000", "TRUE", "TRUE"],
    ],
    Transacciones: [
      ["id", "type", "amountOriginal", "currencyOriginal", "amountBase", "currencyBase", "categoryId", "sourceId", "date", "note", "recurringId", "createdAt", "updatedAt", "TransferId"],
    ],
    Deudas: [
      ["id", "direction", "counterparty", "description", "principalOriginal", "currencyOriginal", "interestRate", "totalInstallments", "startDate", "dueDate", "status", "initialTransactionId", "createdAt", "updatedAt"],
    ],
    AbonosDeuda: [
      ["id", "debtId", "amountOriginal", "principalPortion", "interestPortion", "currencyOriginal", "sourceId", "date", "note", "transactionId", "createdAt"],
    ],
  };
});

describe("API /api/deudas y /api/deudas/abonos", () => {
  it("liquida centavos exactos es-CO ('333,33'), marca deuda como pagada y crea transacción de 14 columnas", async () => {
    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Banco", "Moto", "333,33", "COP", "1,5", "1", "2026-01-01", "2026-09-01", "activa", "", "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z",
    ]);

    const res = await postPayment(
      jsonReq("http://localhost/api/deudas/abonos", "POST", {
        debtId: DEBT_ID,
        principalPortion: 333.33,
        interestPortion: 5,
        affectWallet: true,
        sourceId: SRC_ID,
        date: "2026-08-15",
        note: "Liquidación",
      })
    );
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.settled).toBe(true);
    expect(data.remainingPrincipal).toBe(0);
    expect(state.sheets.Deudas[1][10]).toBe("pagada");
    expect(state.sheets.Transacciones[1]).toHaveLength(14);
    expect(state.sheets.Transacciones[1][13]).toBe("");
  });

  it("rechaza con 400 un abono cuyo monto efectivo aplicado es 0", async () => {
    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Banco", "Moto", "100", "COP", "", "", "2026-01-01", "", "activa", "", "", "",
    ]);
    state.sheets.AbonosDeuda.push([
      PAY_ID, DEBT_ID, "100", "100", "0", "COP", "", "2026-08-01", "", "", "",
    ]);

    const res = await postPayment(
      jsonReq("http://localhost/api/deudas/abonos", "POST", {
        debtId: DEBT_ID,
        principalPortion: 0.01,
        interestPortion: 0,
        affectWallet: false,
        date: "2026-08-15",
      })
    );
    expect(res.status).toBe(400);
  });

  it("PUT /api/deudas reactiva 'pagada' -> 'activa' al subir capital y marca 'pagada' al igualar capital abonado", async () => {
    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Banco", "Moto", "100", "COP", "", "", "2026-01-01", "", "pagada", "", "", "",
    ]);
    state.sheets.AbonosDeuda.push([
      PAY_ID, DEBT_ID, "100", "100", "0", "COP", "", "2026-08-01", "", "", "",
    ]);

    const resUp = await putDebt(
      jsonReq("http://localhost/api/deudas", "PUT", {
        id: DEBT_ID,
        counterparty: "Banco",
        principalOriginal: 200,
        startDate: "2026-01-01",
      })
    );
    expect(resUp.status).toBe(200);
    expect(state.sheets.Deudas[1][10]).toBe("activa");

    const resDown = await putDebt(
      jsonReq("http://localhost/api/deudas", "PUT", {
        id: DEBT_ID,
        counterparty: "Banco",
        principalOriginal: 100,
        startDate: "2026-01-01",
      })
    );
    expect(resDown.status).toBe(200);
    expect(state.sheets.Deudas[1][10]).toBe("pagada");
  });

  it("DELETE /api/deudas/abonos borra la transacción vinculada y reactiva la deuda ANTES de borrar el abono", async () => {
    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Banco", "Moto", "100", "COP", "", "", "2026-01-01", "", "pagada", "", "", "",
    ]);
    state.sheets.AbonosDeuda.push([
      PAY_ID, DEBT_ID, "100", "100", "0", "COP", SRC_ID, "2026-08-01", "", TX_ID, "",
    ]);
    state.sheets.Transacciones.push([
      TX_ID, "gasto", "100", "COP", "100", "COP", "", SRC_ID, "2026-08-01", "Abono", "", "", "", "",
    ]);

    const res = await deletePayment(
      jsonReq(`http://localhost/api/deudas/abonos?id=${PAY_ID}`, "DELETE")
    );
    expect(res.status).toBe(200);
    expect(state.sheets.Deudas[1][10]).toBe("activa");
    expect(state.sheets.Transacciones).toHaveLength(1);
    expect(state.sheets.AbonosDeuda).toHaveLength(1);

    const txDelIdx = state.ops.findIndex((o) => o.startsWith("deleteRows:Transacciones:"));
    const reactivateIdx = state.ops.findIndex((o) => o.startsWith("batchUpdate:Deudas!K"));
    const payDelIdx = state.ops.findIndex((o) => o.startsWith("deleteRows:AbonosDeuda:"));
    expect(txDelIdx).toBeGreaterThanOrEqual(0);
    expect(reactivateIdx).toBeGreaterThanOrEqual(0);
    expect(payDelIdx).toBeGreaterThan(txDelIdx);
    expect(payDelIdx).toBeGreaterThan(reactivateIdx);
  });

  it("DELETE /api/deudas devuelve 409 si tiene abonos y borra transacción inicial ANTES de borrar la deuda", async () => {
    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Banco", "Moto", "100", "COP", "", "", "2026-01-01", "", "activa", TX_ID, "", "",
    ]);
    state.sheets.AbonosDeuda.push([
      PAY_ID, DEBT_ID, "50", "50", "0", "COP", "", "2026-08-01", "", "", "",
    ]);
    state.sheets.Transacciones.push([
      TX_ID, "ingreso", "100", "COP", "100", "COP", "", SRC_ID, "2026-01-01", "Deuda", "", "", "", "",
    ]);

    const conflict = await deleteDebt(
      jsonReq(`http://localhost/api/deudas?id=${DEBT_ID}`, "DELETE")
    );
    expect(conflict.status).toBe(409);

    // Removemos el abono y ahora borramos la deuda
    state.sheets.AbonosDeuda.splice(1, 1);
    state.ops = [];
    const ok = await deleteDebt(
      jsonReq(`http://localhost/api/deudas?id=${DEBT_ID}`, "DELETE")
    );
    expect(ok.status).toBe(200);
    expect(state.sheets.Transacciones).toHaveLength(1);
    expect(state.sheets.Deudas).toHaveLength(1);
    const txDelIdx = state.ops.findIndex((o) => o.startsWith("deleteRows:Transacciones:"));
    const debtDelIdx = state.ops.findIndex((o) => o.startsWith("deleteRows:Deudas:"));
    expect(txDelIdx).toBeGreaterThanOrEqual(0);
    expect(debtDelIdx).toBeGreaterThan(txDelIdx);
  });

  it("POST /api/deudas y /api/deudas/abonos devuelven 400 claro si falta tasa de cambio para USD al mover billetera", async () => {
    const resDebt = await postDebt(
      jsonReq("http://localhost/api/deudas", "POST", {
        direction: "debo",
        counterparty: "Amigo USA",
        principalOriginal: 50,
        currencyOriginal: "USD",
        startDate: "2026-08-15",
        affectWallet: true,
        sourceId: SRC_ID,
      })
    );
    expect(resDebt.status).toBe(400);
    expect((await resDebt.json()).error).toMatch(/No hay tasa de cambio para USD/);

    state.sheets.Deudas.push([
      DEBT_ID, "debo", "Amigo USA", "", "50", "USD", "", "", "2026-08-01", "", "activa", "", "", "",
    ]);
    const resPay = await postPayment(
      jsonReq("http://localhost/api/deudas/abonos", "POST", {
        debtId: DEBT_ID,
        principalPortion: 10,
        interestPortion: 0,
        affectWallet: true,
        sourceId: SRC_ID,
        date: "2026-08-15",
      })
    );
    expect(resPay.status).toBe(400);
    expect((await resPay.json()).error).toMatch(/No hay tasa de cambio para USD/);
  });
});
