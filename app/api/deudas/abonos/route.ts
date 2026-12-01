import { NextRequest, NextResponse } from "next/server";
import { getAccessToken, getSpreadsheetId } from "@/lib/get-spreadsheet-id";
import { SheetsClient } from "@/lib/google-sheets";
import { ensureDebtsSheets, ensureTransaccionesTransferId } from "@/lib/sheets-migration";
import {
  convertDebtAmountOrThrow,
  parseConfigRows,
  parseDebtPaymentRows,
  parseDebtRows,
  parseRateRows,
} from "@/lib/debts-sheets";
import { round2 } from "@/lib/reports";
import { debtPaymentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = debtPaymentSchema.safeParse(body);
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
    const batch = await sheets.batchGet([
      "Deudas!A:N",
      "AbonosDeuda!A:K",
      "Fuentes!A:H",
      "Configuracion!A:C",
      "TasasCambio!A:F",
    ]);

    const debts = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const debt = debts.find((d) => d.id === data.debtId);
    if (!debt) {
      return NextResponse.json({ error: "Deuda no encontrada" }, { status: 404 });
    }
    if (debt.status !== "activa") {
      return NextResponse.json({ error: "Solo se pueden registrar abonos en deudas activas" }, { status: 400 });
    }

    const paymentsForDebt = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []).filter(
      (p) => p.debtId === debt.id
    );
    const paidPrincipal = round2(paymentsForDebt.reduce((acc, p) => acc + p.principalPortion, 0));
    const remainingPrincipal = Math.max(0, round2(debt.principalOriginal - paidPrincipal));

    if (data.principalPortion > remainingPrincipal + 0.01) {
      return NextResponse.json(
        {
          error: `El abono a capital (${data.principalPortion}) supera el saldo pendiente (${remainingPrincipal})`,
        },
        { status: 400 }
      );
    }

    const principalApplied = Math.min(remainingPrincipal, round2(data.principalPortion));
    const interestApplied = round2(data.interestPortion);
    const amountOriginal = round2(principalApplied + interestApplied);
    if (amountOriginal <= 0) {
      return NextResponse.json(
        { error: "La deuda ya no tiene saldo pendiente para aplicar este abono" },
        { status: 400 }
      );
    }
    const now = new Date().toISOString();
    const paymentId = crypto.randomUUID();
    let transactionId = "";

    if (data.affectWallet && data.sourceId) {
      await ensureTransaccionesTransferId(sheets);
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
          amountOriginal,
          debt.currencyOriginal,
          currencyBase,
          data.date,
          rateRows
        );
      } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }

      transactionId = crypto.randomUUID();
      const txType = debt.direction === "debo" ? "gasto" : "ingreso";
      const prefix = debt.direction === "debo" ? "Abono deuda" : "Cobro deuda";
      const txNote = data.note ? `${prefix}: ${debt.counterparty} — ${data.note}` : `${prefix}: ${debt.counterparty}`;

      await sheets.append("Transacciones", [
        transactionId,
        txType,
        amountOriginal,
        debt.currencyOriginal,
        amountBase,
        currencyBase,
        data.categoryId || "",
        data.sourceId,
        data.date,
        txNote,
        "",
        now,
        now,
        "",
      ]);
    }

    await sheets.append("AbonosDeuda", [
      paymentId,
      debt.id,
      amountOriginal,
      principalApplied,
      interestApplied,
      debt.currencyOriginal,
      data.affectWallet && data.sourceId ? data.sourceId : "",
      data.date,
      data.note || "",
      transactionId,
      now,
    ]);

    const newRemaining = Math.max(0, round2(remainingPrincipal - principalApplied));
    const settled = newRemaining <= 0.005;
    if (settled) {
      await sheets.batchUpdate([
        { range: `Deudas!K${debt.rowNumber}`, values: [["pagada"]] },
        { range: `Deudas!N${debt.rowNumber}`, values: [[now]] },
      ]);
    }

    return NextResponse.json({
      success: true,
      id: paymentId,
      transactionId: transactionId || null,
      remainingPrincipal: newRemaining,
      settled,
    });
  } catch (error: any) {
    console.error("POST /api/deudas/abonos error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID de abono requerido" }, { status: 400 });
    }

    const spreadsheetId = await getSpreadsheetId();
    const accessToken = await getAccessToken();
    const sheets = new SheetsClient(accessToken, spreadsheetId);
    await ensureDebtsSheets(sheets, spreadsheetId);

    const batch = await sheets.batchGet(["AbonosDeuda!A:K", "Deudas!A:N", "Transacciones!A:N"]);
    const payments = parseDebtPaymentRows(batch["AbonosDeuda!A:K"] ?? []);
    const payment = payments.find((p) => p.id === id);
    if (!payment) {
      return NextResponse.json({ error: "Abono no encontrado" }, { status: 404 });
    }

    if (payment.transactionId) {
      const txRows = batch["Transacciones!A:N"] ?? [];
      const txIdx = txRows.findIndex((r, i) => i > 0 && r[0] === payment.transactionId);
      if (txIdx > 0) {
        await sheets.deleteRows("Transacciones", txIdx + 1);
      }
    }

    const debts = parseDebtRows(batch["Deudas!A:N"] ?? []);
    const debt = debts.find((d) => d.id === payment.debtId);
    if (debt && debt.status === "pagada") {
      const remainingPayments = payments.filter((p) => p.debtId === debt.id && p.id !== payment.id);
      const remainingPaidPrincipal = round2(remainingPayments.reduce((acc, p) => acc + p.principalPortion, 0));
      if (round2(debt.principalOriginal - remainingPaidPrincipal) > 0.005) {
        const now = new Date().toISOString();
        await sheets.batchUpdate([
          { range: `Deudas!K${debt.rowNumber}`, values: [["activa"]] },
          { range: `Deudas!N${debt.rowNumber}`, values: [[now]] },
        ]);
      }
    }

    await sheets.deleteRows("AbonosDeuda", payment.rowNumber);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/deudas/abonos error:", error);
    return NextResponse.json({ error: error.message || "Error interno" }, { status: 500 });
  }
}
