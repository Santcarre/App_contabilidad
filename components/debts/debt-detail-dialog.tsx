"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatCurrency } from "@/lib/utils";
import { formatDate } from "@/lib/currency";
import type { DebtSummary } from "@/lib/debts";
import type { EnrichedDebtPayment } from "@/hooks/use-debts";
import { Calendar, Percent, Plus, Trash2 } from "lucide-react";

export function DueStatusBadge({ debt }: { debt: DebtSummary }) {
  if (debt.dueStatus === "pagada") {
    return (
      <Badge className="bg-green-100 text-green-800 border-green-200 hover:bg-green-100">
        Pagada
      </Badge>
    );
  }
  if (debt.dueStatus === "cancelada") {
    return <Badge variant="secondary">Cancelada</Badge>;
  }
  if (debt.dueStatus === "vencida") {
    const overdueDays =
      debt.daysUntilDue !== null ? Math.abs(debt.daysUntilDue) : 0;
    return (
      <Badge variant="destructive">
        Vencida{overdueDays > 0 ? ` (${overdueDays}d)` : ""}
      </Badge>
    );
  }
  if (debt.dueStatus === "proxima") {
    const label =
      debt.daysUntilDue === 0
        ? "Vence hoy"
        : `Vence en ${debt.daysUntilDue}d`;
    return (
      <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100">
        {label}
      </Badge>
    );
  }
  if (debt.dueStatus === "al_dia") {
    return (
      <Badge className="bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100">
        Al día
      </Badge>
    );
  }
  return <Badge variant="outline">Sin fecha límite</Badge>;
}

export function DebtDetailDialog({
  debt,
  payments,
  currencyBase,
  onClose,
  onAddPayment,
  onDeletePayment,
  isDeletingPayment = false,
}: {
  debt: DebtSummary | null;
  payments: EnrichedDebtPayment[];
  currencyBase: string;
  onClose: () => void;
  onAddPayment: (debtId: string) => void;
  onDeletePayment: (payment: EnrichedDebtPayment) => void;
  isDeletingPayment?: boolean;
}) {
  if (!debt) return null;

  const debtPayments = payments
    .filter((p) => p.debtId === debt.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const showBase = debt.currencyOriginal !== currencyBase;
  const isReceivable = debt.direction === "me_deben";

  return (
    <Dialog open={Boolean(debt)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{debt.counterparty}</DialogTitle>
            <Badge variant={isReceivable ? "secondary" : "destructive"}>
              {isReceivable ? "Por cobrar" : "Por pagar"}
            </Badge>
            <DueStatusBadge debt={debt} />
          </div>
          <DialogDescription>{debt.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Saldo pendiente</p>
              <p className="text-lg font-bold mt-0.5 break-words">
                {formatCurrency(debt.remainingPrincipal, debt.currencyOriginal)}
              </p>
              {showBase && (
                <p className="text-xs text-muted-foreground">
                  ≈ {formatCurrency(debt.remainingBase, currencyBase)}
                </p>
              )}
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Capital inicial</p>
              <p className="text-lg font-semibold mt-0.5 break-words">
                {formatCurrency(debt.principalOriginal, debt.currencyOriginal)}
              </p>
              {showBase && (
                <p className="text-xs text-muted-foreground">
                  ≈ {formatCurrency(debt.principalBase, currencyBase)}
                </p>
              )}
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Capital abonado</p>
              <p className="text-base font-semibold text-green-600 mt-0.5 break-words">
                {formatCurrency(debt.paidPrincipal, debt.currencyOriginal)}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Intereses pagados</p>
              <p className="text-base font-semibold mt-0.5 break-words">
                {formatCurrency(debt.paidInterest, debt.currencyOriginal)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progreso de capital</span>
              <span className="font-medium text-foreground">
                {debt.progressPct}%
              </span>
            </div>
            <Progress value={debt.progressPct} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                Inicio: {formatDate(debt.startDate)}
              </span>
              {debt.dueDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Vence: {formatDate(debt.dueDate)}
                </span>
              )}
              {debt.interestRate != null && (
                <span className="inline-flex items-center gap-1">
                  <Percent className="h-3.5 w-3.5" />
                  {debt.interestRate}% mensual
                </span>
              )}
              {debt.totalInstallments != null && (
                <span>
                  Cuotas: {debt.paidInstallments} / {debt.totalInstallments}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Historial de abonos ({debtPayments.length})
              </h3>
              {debt.status === "activa" && debt.remainingPrincipal > 0 && (
                <Button
                  size="sm"
                  className="min-h-[36px]"
                  onClick={() => onAddPayment(debt.id)}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {isReceivable ? "Registrar cobro" : "Registrar abono"}
                </Button>
              )}
            </div>

            {debtPayments.length === 0 ? (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                Aún no hay abonos registrados para esta deuda.
              </p>
            ) : (
              <ul className="space-y-2">
                {debtPayments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">
                          {formatCurrency(p.amountOriginal, p.currencyOriginal)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDate(p.date)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Capital:{" "}
                        {formatCurrency(p.principalPortion, p.currencyOriginal)}
                        {p.interestPortion > 0
                          ? ` · Interés: ${formatCurrency(p.interestPortion, p.currencyOriginal)}`
                          : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {p.sourceName
                          ? `Medio: ${p.sourceName}`
                          : "Solo historial (sin billetera)"}
                        {p.note ? ` · ${p.note}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10 flex-shrink-0 text-red-600 hover:text-red-700"
                      aria-label="Eliminar abono"
                      disabled={isDeletingPayment}
                      onClick={() => onDeletePayment(p)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="min-h-[40px]">
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
