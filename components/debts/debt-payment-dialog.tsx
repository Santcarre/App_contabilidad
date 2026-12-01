"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyField, parseMoneyInput } from "@/components/ui/money-field";
import { useSources } from "@/hooks/use-sources";
import { useCreateDebtPayment } from "@/hooks/use-debts";
import { localToday } from "@/hooks/use-billeteras";
import { suggestPaymentBreakdown, type DebtSummary } from "@/lib/debts";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";

function numberToRawMoney(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  const rounded = Math.round(n * 100) / 100;
  return String(rounded).replace(".", ",");
}

export function DebtPaymentDialog({
  open,
  onOpenChange,
  debts,
  initialDebtId,
  currencyBase,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  debts: DebtSummary[];
  initialDebtId: string | null;
  currencyBase: string;
}) {
  const activeDebts = useMemo(
    () =>
      debts.filter((d) => d.status === "activa" && d.remainingPrincipal > 0),
    [debts]
  );
  const { data: sources = [] } = useSources();
  const activeSources = useMemo(
    () => sources.filter((s) => s.active !== false),
    [sources]
  );
  const createPayment = useCreateDebtPayment();

  const [selectedDebtId, setSelectedDebtId] = useState("");
  const [principalRaw, setPrincipalRaw] = useState("");
  const [interestRaw, setInterestRaw] = useState("");
  const [affectWallet, setAffectWallet] = useState(true);
  const [sourceId, setSourceId] = useState("");
  const [date, setDate] = useState(localToday());
  const [note, setNote] = useState("");

  const selectedDebt = useMemo(
    () => activeDebts.find((d) => d.id === selectedDebtId) ?? null,
    [activeDebts, selectedDebtId]
  );

  function applySuggestedAmounts(debt: DebtSummary | null) {
    if (!debt) {
      setPrincipalRaw("");
      setInterestRaw("");
      return;
    }
    const { suggestedPrincipal, suggestedInterest } = suggestPaymentBreakdown({
      remainingPrincipal: debt.remainingPrincipal,
      interestRate: debt.interestRate,
      totalInstallments: debt.totalInstallments,
      paidInstallments: debt.paidInstallments,
    });
    setPrincipalRaw(
      suggestedPrincipal != null ? numberToRawMoney(suggestedPrincipal) : ""
    );
    setInterestRaw(
      suggestedInterest > 0 ? numberToRawMoney(suggestedInterest) : ""
    );
  }

  const wasOpenRef = useRef(false);
  const lastInitialIdRef = useRef<string | null>(null);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const targetChanged = open && initialDebtId !== lastInitialIdRef.current;
    wasOpenRef.current = open;
    lastInitialIdRef.current = open ? initialDebtId : null;

    if (!justOpened && !targetChanged) return;
    const target =
      (initialDebtId && activeDebts.find((d) => d.id === initialDebtId)) ||
      activeDebts[0] ||
      null;
    setSelectedDebtId(target?.id ?? "");
    applySuggestedAmounts(target);
    setAffectWallet(true);
    const def = activeSources.find((s) => s.isDefault) ?? activeSources[0];
    setSourceId(def?.id ?? "");
    setDate(localToday());
    setNote("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDebtId]);

  useEffect(() => {
    if (!open || sourceId || activeSources.length === 0) return;
    const def = activeSources.find((s) => s.isDefault) ?? activeSources[0];
    if (def) setSourceId(def.id);
  }, [open, sourceId, activeSources]);

  function handleDebtChange(nextId: string) {
    setSelectedDebtId(nextId);
    const nextDebt = activeDebts.find((d) => d.id === nextId) ?? null;
    applySuggestedAmounts(nextDebt);
  }

  const principalValue = parseMoneyInput(principalRaw);
  const interestValue = parseMoneyInput(interestRaw);
  const totalValue = Math.round((principalValue + interestValue) * 100) / 100;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDebt) {
      toast.error("Selecciona una deuda activa");
      return;
    }
    if (principalValue <= 0 && interestValue <= 0) {
      toast.error("El abono a capital o el interés debe ser mayor a 0");
      return;
    }
    if (affectWallet && !sourceId) {
      toast.error("Selecciona un medio de pago");
      return;
    }

    try {
      await createPayment.mutateAsync({
        debtId: selectedDebt.id,
        principalPortion: principalValue,
        interestPortion: interestValue,
        date,
        affectWallet,
        sourceId: affectWallet ? sourceId : undefined,
        note: note.trim() || undefined,
      });
      onOpenChange(false);
    } catch {
      // Error toast already handled in mutation onError
    }
  }

  const isReceivable = selectedDebt?.direction === "me_deben";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isReceivable ? "Registrar cobro" : "Registrar abono"}
          </DialogTitle>
          <DialogDescription>
            Registra un abono a capital e intereses. Por defecto se sincroniza
            con tu billetera y transacciones.
          </DialogDescription>
        </DialogHeader>

        {activeDebts.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            No tienes deudas activas pendientes por abonar.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="payment-debt">Deuda</Label>
              <Select value={selectedDebtId} onValueChange={handleDebtChange}>
                <SelectTrigger id="payment-debt">
                  <SelectValue placeholder="Selecciona una deuda" />
                </SelectTrigger>
                <SelectContent>
                  {activeDebts.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.counterparty}
                      {d.description ? ` — ${d.description}` : ""} (
                      {formatCurrency(d.remainingPrincipal, d.currencyOriginal)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedDebt && (
              <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        Saldo pendiente
                      </span>
                      <Badge
                        variant={
                          selectedDebt.direction === "debo"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {selectedDebt.direction === "debo"
                          ? "Por pagar"
                          : "Por cobrar"}
                      </Badge>
                    </div>
                    <p className="text-lg font-bold">
                      {formatCurrency(
                        selectedDebt.remainingPrincipal,
                        selectedDebt.currencyOriginal
                      )}
                    </p>
                    {selectedDebt.currencyOriginal !== currencyBase && (
                      <p className="text-xs text-muted-foreground">
                        ≈{" "}
                        {formatCurrency(
                          selectedDebt.remainingBase,
                          currencyBase
                        )}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[38px]"
                    onClick={() =>
                      setPrincipalRaw(
                        numberToRawMoney(selectedDebt.remainingPrincipal)
                      )
                    }
                  >
                    Liquidar total
                  </Button>
                </div>
                {(selectedDebt.totalInstallments != null ||
                  selectedDebt.interestRate != null) && (
                  <p className="text-xs text-muted-foreground">
                    {selectedDebt.totalInstallments != null
                      ? `Cuotas: ${selectedDebt.paidInstallments} / ${selectedDebt.totalInstallments}`
                      : ""}
                    {selectedDebt.totalInstallments != null &&
                    selectedDebt.interestRate != null
                      ? " · "
                      : ""}
                    {selectedDebt.interestRate != null
                      ? `Tasa mensual: ${selectedDebt.interestRate}%`
                      : ""}
                  </p>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyField
                id="payment-principal"
                label="Abono a capital"
                value={principalRaw}
                onChange={setPrincipalRaw}
                hint="Reduce el saldo de la deuda"
              />
              <MoneyField
                id="payment-interest"
                label="Interés"
                value={interestRaw}
                onChange={setInterestRaw}
                hint="No reduce el capital pendiente"
              />
            </div>

            {selectedDebt && (
              <div className="flex items-center justify-between rounded-lg bg-primary/5 border border-primary/20 px-3 py-2.5">
                <span className="text-sm font-medium">Total del abono</span>
                <span className="text-base font-bold">
                  {formatCurrency(totalValue, selectedDebt.currencyOriginal)}
                </span>
              </div>
            )}

            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="payment-affect-wallet" className="cursor-pointer">
                    Registrar en billetera
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {isReceivable
                      ? "Registra un ingreso real en tu billetera."
                      : "Registra un gasto real en tu billetera."}
                  </p>
                </div>
                <Switch
                  id="payment-affect-wallet"
                  checked={affectWallet}
                  onCheckedChange={setAffectWallet}
                />
              </div>

              {affectWallet && (
                <div className="space-y-2">
                  <Label htmlFor="payment-source">Medio de pago</Label>
                  <Select value={sourceId} onValueChange={setSourceId}>
                    <SelectTrigger id="payment-source">
                      <SelectValue placeholder="Selecciona un medio de pago" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSources.map((src) => (
                        <SelectItem key={src.id} value={src.id}>
                          {src.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="payment-date">Fecha</Label>
                <Input
                  id="payment-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-note">Nota — opcional</Label>
                <Input
                  id="payment-note"
                  placeholder="Ej: Cuota 2, transferencia"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={createPayment.isPending}
                className="min-h-[42px]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createPayment.isPending}
                className="min-h-[42px]"
              >
                {createPayment.isPending
                  ? "Registrando..."
                  : isReceivable
                  ? "Guardar cobro"
                  : "Guardar abono"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
