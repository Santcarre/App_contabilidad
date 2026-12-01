import { SheetsClient } from "@/lib/google-sheets";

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
