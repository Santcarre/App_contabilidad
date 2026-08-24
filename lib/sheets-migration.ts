import { SheetsClient } from "@/lib/google-sheets";

/**
 * Asegura que la columna N de Transacciones tenga el encabezado "TransferId"
 * (sin dejar huecos en el encabezado, para que el append no se desplace).
 * Idempotente.
 */
export async function ensureTransaccionesTransferId(sheets: SheetsClient): Promise<void> {
  try {
    const header = await sheets.getRows("Transacciones!A1:N1");
    const row = header[0] ?? [];
    if (row[13] !== "TransferId") {
      await sheets.update("Transacciones!N1", [["TransferId"]]);
    }
  } catch {
    // Si la hoja/aún no existe el encabezado, el append definirá el rango.
  }
}
