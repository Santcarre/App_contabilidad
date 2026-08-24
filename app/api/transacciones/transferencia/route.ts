import { getSpreadsheetId, getAccessToken } from "@/lib/get-spreadsheet-id";
import { SheetsClient } from "@/lib/google-sheets";
import { transferSchema } from "@/lib/validation";
import { getRate, parseStoredRate, type RateRow } from "@/lib/currency";
import { buildTransferId } from "@/lib/transactions";
import { ensureTransaccionesTransferId } from "@/lib/sheets-migration";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = transferSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisa los datos de la transferencia." }, { status: 400 });
    }
    if (parsed.data.fromSourceId === parsed.data.toSourceId) {
      return NextResponse.json({ error: "La billetera de origen y destino deben ser distintas." }, { status: 400 });
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);

    const [sources, exchangeRates, config] = await Promise.all([
      (async () => {
        const r = await sheets.getRows("Fuentes!A:H");
        return r.slice(1).filter((x) => x[6] === "TRUE").map((row) => ({ id: row[0], name: row[1] }));
      })(),
      (async () => {
        const r = await sheets.getRows("TasasCambio!A:F");
        return r.slice(1).filter((x) => x[0]).map((row) => ({
          baseCurrency: row[0], targetCurrency: row[1], rate: parseStoredRate(row[2]),
          source: row[3] === "manual" ? ("manual" as const) : ("auto" as const), date: row[4], fetchedAt: row[5],
        }));
      })(),
      (async () => {
        const r = await sheets.getRows("Configuracion!A:C");
        const c: Record<string, any> = {};
        for (const row of r) {
          if (!row[0] || row[0] === "key") continue;
          try { c[row[0]] = JSON.parse(row[1]); } catch { c[row[0]] = row[1]; }
        }
        return c;
      })(),
    ]);

    const currencyBase = config.currencyBase || "COP";
    const from = sources.find((s) => s.id === parsed.data.fromSourceId);
    const to = sources.find((s) => s.id === parsed.data.toSourceId);
    if (!from || !to) throw new Error("SOURCE_NOT_FOUND");

    let amountBase = parsed.data.amountOriginal;
    if (parsed.data.currencyOriginal !== currencyBase) {
      const manualRates = exchangeRates.filter((r) => r.source === "manual" && r.baseCurrency === currencyBase);
      const autoRates = exchangeRates.filter((r) => r.source === "auto" && r.baseCurrency === currencyBase);
      const rate = getRate(currencyBase, parsed.data.currencyOriginal, parsed.data.date, manualRates, autoRates);
      amountBase = parsed.data.amountOriginal * rate;
    }
    amountBase = Math.round(amountBase * 100) / 100;

    const now = new Date().toISOString();
    const linkId = crypto.randomUUID();
    const note = parsed.data.note?.trim();
    const fromNote = note ? `Transferencia: ${note}` : `Transferencia a ${to.name}`;
    const toNote = note ? `Transferencia: ${note}` : `Transferencia desde ${from.name}`;

    await ensureTransaccionesTransferId(sheets);

    await sheets.append("Transacciones", [
      crypto.randomUUID(), "gasto", parsed.data.amountOriginal, parsed.data.currencyOriginal, amountBase, currencyBase, "",
      parsed.data.fromSourceId, parsed.data.date, fromNote, "", now, now,
      buildTransferId(linkId, parsed.data.toSourceId, "out"),
    ]);
    await sheets.append("Transacciones", [
      crypto.randomUUID(), "ingreso", parsed.data.amountOriginal, parsed.data.currencyOriginal, amountBase, currencyBase, "",
      parsed.data.toSourceId, parsed.data.date, toNote, "", now, now,
      buildTransferId(linkId, parsed.data.fromSourceId, "in"),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}
