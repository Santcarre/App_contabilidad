import { SheetsClient } from "@/lib/google-sheets";

export const DEUDAS_HEADERS = [
  "id",
  "direction",
  "counterparty",
  "description",
  "principalOriginal",
  "currencyOriginal",
  "interestRate",
  "totalInstallments",
  "startDate",
  "dueDate",
  "status",
  "initialTransactionId",
  "createdAt",
  "updatedAt",
];

export const ABONOS_DEUDA_HEADERS = [
  "id",
  "debtId",
  "amountOriginal",
  "principalPortion",
  "interestPortion",
  "currencyOriginal",
  "sourceId",
  "date",
  "note",
  "transactionId",
  "createdAt",
];

const migratedDebtsSpreadsheets = new Set<string>();
const inFlightDebtsMigrations = new Map<string, Promise<void>>();

export function resetDebtsMigrationCache(): void {
  migratedDebtsSpreadsheets.clear();
  inFlightDebtsMigrations.clear();
}

export async function ensureDebtsSheets(
  sheets: Pick<SheetsClient, "getSheetTitles" | "createSheetsWithHeaders">,
  spreadsheetId: string
): Promise<void> {
  if (migratedDebtsSpreadsheets.has(spreadsheetId)) return;
  const existingPromise = inFlightDebtsMigrations.get(spreadsheetId);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    const existing = new Set(await sheets.getSheetTitles());
    const missing: Array<{ title: string; headers: string[] }> = [];
    if (!existing.has("Deudas")) {
      missing.push({ title: "Deudas", headers: DEUDAS_HEADERS });
    }
    if (!existing.has("AbonosDeuda")) {
      missing.push({ title: "AbonosDeuda", headers: ABONOS_DEUDA_HEADERS });
    }
    if (missing.length > 0) {
      await sheets.createSheetsWithHeaders(missing);
    }
    migratedDebtsSpreadsheets.add(spreadsheetId);
  })();

  inFlightDebtsMigrations.set(spreadsheetId, task);
  try {
    await task;
  } finally {
    inFlightDebtsMigrations.delete(spreadsheetId);
  }
}

export function needsTransferIdHeader(rows: any[][]): boolean {
  if (rows.length === 0) return false;
  return (rows[0] ?? [])[13] !== "TransferId";
}

/**
 * Asegura que la columna N de Transacciones tenga el encabezado "TransferId"
 * (sin dejar huecos en el encabezado, para que el append no se desplace).
 * Idempotente.
 */
export async function ensureTransaccionesTransferId(sheets: SheetsClient): Promise<void> {
  try {
    const header = await sheets.getRows("Transacciones!A1:N1");
    if (needsTransferIdHeader(header)) {
      await sheets.update("Transacciones!N1", [["TransferId"]]);
    }
  } catch {
    // Si la hoja/aún no existe el encabezado, el append definirá el rango.
  }
}
