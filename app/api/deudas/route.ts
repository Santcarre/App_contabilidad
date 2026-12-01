import { NextRequest, NextResponse } from "next/server";
import { getAccessToken, getSpreadsheetId } from "@/lib/get-spreadsheet-id";
import { SheetsClient } from "@/lib/google-sheets";
import { ensureDebtsSheets, ensureTransaccionesTransferId } from "@/lib/sheets-migration";
import {
  computeDebtSummary,
  sortDebtsByUrgency,
  summarizeDebts,
  type DebtPaymentRecord,
} from "@/lib/debts";
import {
  convertDebtAmountOrThrow,
  parseConfigRows,
  parseDebtPaymentRows,
  parseDebtRows,
  parseRateRows,
  serverLocalToday,
} from "@/lib/debts-sheets";
import { convertAmountToBase } from "@/lib/currency";
import { round2 } from "@/lib/reports";
import { debtSchema, debtUpdateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const todayParam = request.nextUrl.searchParams.get("today");
    const today = todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam) ? todayParam : serverLocalToday();

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const batch = await sheets.batchGet([
      "Deudas!A:N",
      "AbonosDeuda!A:K",
      "Fuentes!A:H",
      "Configuracion!A:C",
      "TasasCambio!A:F",
    ]);

    const config = parseConfigRows(batch["Configuracion!A:C"] ?? []);
    const currencyBase = config.currencyBase || "COP";
    const rateRows = parseRateRows(batch["TasasCambio!A:F"] ?? []);
    const debtRows = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const paymentRows = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []);

    const sourcesMap = new Map<string, { name: string; icon?: string; color?: string }>();
    for (const r of (batch["Fuentes!A:H"] ?? []).slice(1)) {
      if (r[0]) sourcesMap.set(r[0], { name: r[1], icon: r[3], color: r[4] });
    }

    const paymentsByDebt = new Map<string, DebtPaymentRecord[]>();
    for (const p of paymentRows) {
      const list = paymentsByDebt.get(p.debtId) ?? [];
      list.push(p);
      paymentsByDebt.set(p.debtId, list);
    }

    const debtSummaries = sortDebtsByUrgency(
      debtRows.map(({ rowNumber: _rn, ...d }) =>
        computeDebtSummary(d, paymentsByDebt.get(d.id) ?? [], currencyBase, rateRows, today)
      )
    );
    const debtById = new Map(debtSummaries.map((d) => [d.id, d]));

    const payments = paymentRows
      .map(({ rowNumber: _rn, ...p }) => {
        const parent = debtById.get(p.debtId);
        const src = p.sourceId ? sourcesMap.get(p.sourceId) : undefined;
        return {
          ...p,
          debtCounterparty: parent?.counterparty ?? "Deuda eliminada",
          debtDirection: parent?.direction ?? "debo",
          sourceName: src?.name,
          sourceIcon: src?.icon,
          sourceColor: src?.color,
          amountBase: round2(
            convertAmountToBase(p.amountOriginal, p.currencyOriginal, currencyBase, p.date || today, rateRows)
          ),
        };
      })
      .sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const summary = summarizeDebts(debtSummaries);
    return NextResponse.json({ debts: debtSummaries, payments, summary, currencyBase, today });
  } catch (error: any) {
    console.error("GET /api/deudas error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = debtSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const data = parsed.data;
    const now = new Date().toISOString();
    const debtId = crypto.randomUUID();
    let initialTransactionId = "";

    if (data.affectWallet && data.sourceId) {
      await ensureTransaccionesTransferId(sheets);
      const batch = await sheets.batchGet(["Fuentes!A:H", "Configuracion!A:C", "TasasCambio!A:F"]);
      const sources = (batch["Fuentes!A:H"] ?? []).slice(1).filter((r) => r[0] && r[6] === "TRUE");
      const source = sources.find((r) => r[0] === data.sourceId);
      if (!source) {
        return NextResponse.json({ error: "Medio de pago no encontrado" }, { status: 404 });
      }
      const config = parseConfigRows(batch["Configuracion!A:C"] ?? []);
      const currencyBase = config.currencyBase || "COP";
      const rateRows = parseRateRows(batch["TasasCambio!A:F"] ?? []);

      let amountBase: number;
      try {
        amountBase = convertDebtAmountOrThrow(
          data.principalOriginal,
          data.currencyOriginal,
          currencyBase,
          data.startDate,
          rateRows
        );
      } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }

      initialTransactionId = crypto.randomUUID();
      const txType = data.direction === "debo" ? "ingreso" : "gasto";
      const prefix = data.direction === "debo" ? "Préstamo recibido" : "Préstamo otorgado";
      const txNote = data.description ? `${prefix}: ${data.counterparty} — ${data.description}` : `${prefix}: ${data.counterparty}`;

      await sheets.append("Transacciones", [
        initialTransactionId,
        txType,
        data.principalOriginal,
        data.currencyOriginal,
        amountBase,
        currencyBase,
        data.categoryId || "",
        data.sourceId,
        data.startDate,
        txNote,
        "",
        now,
        now,
        "",
      ]);
    }

    await sheets.append("Deudas", [
      debtId,
      data.direction,
      data.counterparty,
      data.description || "",
      data.principalOriginal,
      data.currencyOriginal,
      data.interestRate ?? "",
      data.totalInstallments ?? "",
      data.startDate,
      data.dueDate || "",
      "activa",
      initialTransactionId,
      now,
      now,
    ]);

    return NextResponse.json({ success: true, id: debtId, initialTransactionId: initialTransactionId || null });
  } catch (error: any) {
    console.error("POST /api/deudas error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...rest } = body ?? {};
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "ID de deuda requerido" }, { status: 400 });
    }
    const parsed = debtUpdateSchema.safeParse(rest);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const batch = await sheets.batchGet(["Deudas!A:N", "AbonosDeuda!A:K"]);
    const debts = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const existing = debts.find((d) => d.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Deuda no encontrada" }, { status: 404 });
    }

    const payments = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []).filter((p) => p.debtId === id);
    const paidPrincipal = round2(payments.reduce((acc, p) => acc + p.principalPortion, 0));
    if (parsed.data.principalOriginal + 0.005 < paidPrincipal) {
      return NextResponse.json(
        { error: `El monto inicial no puede ser menor al capital ya abonado (${paidPrincipal})` },
        { status: 400 }
      );
    }

    const remainingAfterEdit = round2(parsed.data.principalOriginal - paidPrincipal);
    let nextStatus = existing.status;
    if (parsed.data.status === "cancelada") {
      nextStatus = "cancelada";
    } else if (parsed.data.status === "pagada" && existing.status !== "pagada") {
      nextStatus = "pagada";
    } else if (parsed.data.status === "activa" && existing.status === "cancelada") {
      nextStatus = remainingAfterEdit <= 0.005 ? "pagada" : "activa";
    } else if (existing.status !== "cancelada") {
      nextStatus = remainingAfterEdit <= 0.005 ? "pagada" : "activa";
    }

    const now = new Date().toISOString();
    await sheets.update(`Deudas!A${existing.rowNumber}:N${existing.rowNumber}`, [
      [
        existing.id,
        existing.direction,
        parsed.data.counterparty,
        parsed.data.description || "",
        parsed.data.principalOriginal,
        existing.currencyOriginal,
        parsed.data.interestRate ?? "",
        parsed.data.totalInstallments ?? "",
        parsed.data.startDate,
        parsed.data.dueDate || "",
        nextStatus,
        existing.initialTransactionId || "",
        existing.createdAt,
        now,
      ],
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("PUT /api/deudas error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const batch = await sheets.batchGet(["Deudas!A:N", "AbonosDeuda!A:K", "Transacciones!A:N"]);
    const debts = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const existing = debts.find((d) => d.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Deuda no encontrada" }, { status: 404 });
    }

    const payments = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []).filter((p) => p.debtId === id);
    if (payments.length > 0) {
      return NextResponse.json(
        {
          error:
            "Esta deuda tiene abonos registrados. Elimina primero sus abonos o márcala como cancelada.",
        },
        { status: 409 }
      );
    }

    if (existing.initialTransactionId) {
      const txRows = batch["Transacciones!A:N"] ?? [];
      const txIdx = txRows.findIndex((r, i) => i > 0 && r[0] === existing.initialTransactionId);
      if (txIdx > 0) {
        await sheets.deleteRows("Transacciones", txIdx + 1);
      }
    }

    await sheets.deleteRows("Deudas", existing.rowNumber);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/deudas error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}
