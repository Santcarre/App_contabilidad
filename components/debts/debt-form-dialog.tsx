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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyField, parseMoneyInput } from "@/components/ui/money-field";
import CurrencySelect from "@/components/ui/currency-select";
import { useSources } from "@/hooks/use-sources";
import { useCreateDebt, useUpdateDebt } from "@/hooks/use-debts";
import { localToday } from "@/hooks/use-billeteras";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { DebtDirection, DebtStatus, DebtSummary } from "@/lib/debts";
import { toast } from "sonner";

function numberToRawMoney(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  const rounded = Math.round(n * 100) / 100;
  return String(rounded).replace(".", ",");
}

export function DebtFormDialog({
  open,
  onOpenChange,
  editingDebt,
  defaultDirection,
  currencyBase,
  activeCurrencies,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editingDebt: DebtSummary | null;
  defaultDirection: DebtDirection;
  currencyBase: string;
  activeCurrencies: string[];
}) {
  const { data: sources = [] } = useSources();
  const activeSources = useMemo(
    () => sources.filter((s) => s.active !== false),
    [sources]
  );
  const createDebt = useCreateDebt();
  const updateDebt = useUpdateDebt();

  const [direction, setDirection] = useState<DebtDirection>(defaultDirection);
  const [counterparty, setCounterparty] = useState("");
  const [description, setDescription] = useState("");
  const [principalRaw, setPrincipalRaw] = useState("");
  const [currencyOriginal, setCurrencyOriginal] = useState(currencyBase);
  const [interestRate, setInterestRate] = useState("");
  const [totalInstallments, setTotalInstallments] = useState("");
  const [startDate, setStartDate] = useState(localToday());
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<DebtStatus>("activa");
  const [affectWallet, setAffectWallet] = useState(false);
  const [sourceId, setSourceId] = useState("");

  const currencyOptions = useMemo(() => {
    const baseList =
      activeCurrencies.length > 0
        ? activeCurrencies
        : SUPPORTED_CURRENCIES.map((c) => c.code);
    const set = new Set<string>([currencyBase, ...baseList]);
    if (editingDebt?.currencyOriginal) set.add(editingDebt.currencyOriginal);
    return Array.from(set);
  }, [activeCurrencies, currencyBase, editingDebt]);

  const wasOpenRef = useRef(false);
  const lastEditIdRef = useRef<string | null>(null);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const editTargetChanged = open && (editingDebt?.id ?? null) !== lastEditIdRef.current;
    wasOpenRef.current = open;
    lastEditIdRef.current = open ? (editingDebt?.id ?? null) : null;

    if (!justOpened && !editTargetChanged) return;
    if (editingDebt) {
      setDirection(editingDebt.direction);
      setCounterparty(editingDebt.counterparty);
      setDescription(editingDebt.description ?? "");
      setPrincipalRaw(numberToRawMoney(editingDebt.principalOriginal));
      setCurrencyOriginal(editingDebt.currencyOriginal);
      setInterestRate(
        editingDebt.interestRate != null ? String(editingDebt.interestRate) : ""
      );
      setTotalInstallments(
        editingDebt.totalInstallments != null
          ? String(editingDebt.totalInstallments)
          : ""
      );
      setStartDate(editingDebt.startDate);
      setDueDate(editingDebt.dueDate ?? "");
      setStatus(editingDebt.status);
      setAffectWallet(false);
    } else {
      setDirection(defaultDirection);
      setCounterparty("");
      setDescription("");
      setPrincipalRaw("");
      setCurrencyOriginal(currencyBase);
      setInterestRate("");
      setTotalInstallments("");
      setStartDate(localToday());
      setDueDate("");
      setStatus("activa");
      setAffectWallet(false);
      const def = activeSources.find((s) => s.isDefault) ?? activeSources[0];
      setSourceId(def?.id ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingDebt?.id, defaultDirection, currencyBase]);

  useEffect(() => {
    if (!open || editingDebt || sourceId || activeSources.length === 0) return;
    const def = activeSources.find((s) => s.isDefault) ?? activeSources[0];
    if (def) setSourceId(def.id);
  }, [open, editingDebt, sourceId, activeSources]);

  const isPending = createDebt.isPending || updateDebt.isPending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const principalOriginal = parseMoneyInput(principalRaw);
    if (!counterparty.trim()) {
      toast.error("Ingresa la persona o entidad");
      return;
    }
    if (principalOriginal <= 0) {
      toast.error("El monto debe ser mayor a 0");
      return;
    }
    if (dueDate && dueDate < startDate) {
      toast.error("La fecha de vencimiento no puede ser anterior al inicio");
      return;
    }

    const parsedRate =
      interestRate.trim() === ""
        ? null
        : Number(interestRate.replace(",", "."));
    if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)) {
      toast.error("La tasa mensual debe estar entre 0 y 100");
      return;
    }

    const parsedInstallments =
      totalInstallments.trim() === "" ? null : parseInt(totalInstallments, 10);
    if (
      parsedInstallments !== null &&
      (!Number.isInteger(parsedInstallments) || parsedInstallments < 1 || parsedInstallments > 600)
    ) {
      toast.error("Las cuotas deben ser un entero entre 1 y 600");
      return;
    }

    if (!editingDebt && affectWallet && !sourceId) {
      toast.error("Selecciona un medio de pago para registrar el movimiento");
      return;
    }

    try {
      if (editingDebt) {
        await updateDebt.mutateAsync({
          id: editingDebt.id,
          counterparty: counterparty.trim(),
          description: description.trim() || null,
          principalOriginal,
          interestRate: parsedRate,
          totalInstallments: parsedInstallments,
          startDate,
          dueDate: dueDate || null,
          ...(status !== editingDebt.status ? { status } : {}),
        });
      } else {
        await createDebt.mutateAsync({
          direction,
          counterparty: counterparty.trim(),
          description: description.trim() || null,
          principalOriginal,
          currencyOriginal,
          interestRate: parsedRate,
          totalInstallments: parsedInstallments,
          startDate,
          dueDate: dueDate || null,
          affectWallet,
          sourceId: affectWallet ? sourceId : undefined,
        });
      }
      onOpenChange(false);
    } catch {
      // Error toast already handled in mutation onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingDebt ? "Editar deuda" : "Nueva deuda"}
          </DialogTitle>
          <DialogDescription>
            {editingDebt
              ? "Actualiza los datos de esta deuda. Los abonos ya registrados se conservarán."
              : "Registra dinero que debes o que te deben, con cuotas, interés y fecha límite opcionales."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de deuda</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={direction === "debo" ? "default" : "outline"}
                className="min-h-[42px]"
                disabled={Boolean(editingDebt)}
                onClick={() => setDirection("debo")}
              >
                Debo (Por pagar)
              </Button>
              <Button
                type="button"
                variant={direction === "me_deben" ? "default" : "outline"}
                className="min-h-[42px]"
                disabled={Boolean(editingDebt)}
                onClick={() => setDirection("me_deben")}
              >
                Me deben (Por cobrar)
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="debt-counterparty">
                {direction === "debo" ? "Acreedor (a quién debo)" : "Deudor (quién me debe)"}
              </Label>
              <Input
                id="debt-counterparty"
                placeholder={direction === "debo" ? "Ej: Bancolombia, Juan" : "Ej: María, Carlos"}
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="debt-description">Concepto — opcional</Label>
              <Input
                id="debt-description"
                placeholder="Ej: Préstamo moto, arriendo"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <MoneyField
                id="debt-principal"
                label="Capital inicial"
                value={principalRaw}
                onChange={setPrincipalRaw}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="debt-currency">Moneda</Label>
              {editingDebt ? (
                <Input id="debt-currency" value={currencyOriginal} disabled />
              ) : (
                <CurrencySelect
                  id="debt-currency"
                  value={currencyOriginal}
                  onChange={setCurrencyOriginal}
                  options={currencyOptions}
                />
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="debt-interest">Tasa mensual (%) — opcional</Label>
              <Input
                id="debt-interest"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                max="100"
                placeholder="Ej: 1.5"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="debt-installments">Cuotas totales — opcional</Label>
              <Input
                id="debt-installments"
                type="number"
                inputMode="numeric"
                min="1"
                max="600"
                placeholder="Ej: 12"
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="debt-start-date">Fecha inicio</Label>
              <Input
                id="debt-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="debt-due-date">Fecha vencimiento — opcional</Label>
              <Input
                id="debt-due-date"
                type="date"
                value={dueDate}
                min={startDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {editingDebt ? (
            <div className="space-y-2">
              <Label htmlFor="debt-status">Estado</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as DebtStatus)}
              >
                <SelectTrigger id="debt-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="activa">Activa</SelectItem>
                  <SelectItem value="pagada">Pagada</SelectItem>
                  <SelectItem value="cancelada">Cancelada</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="debt-affect-wallet" className="cursor-pointer">
                    Afecta billetera hoy
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {direction === "debo"
                      ? "Crea un ingreso en tu billetera por el dinero recibido hoy."
                      : "Crea un gasto en tu billetera por el dinero prestado hoy."}
                  </p>
                </div>
                <Switch
                  id="debt-affect-wallet"
                  checked={affectWallet}
                  onCheckedChange={setAffectWallet}
                />
              </div>

              {affectWallet && (
                <div className="space-y-2">
                  <Label htmlFor="debt-source">Medio de pago</Label>
                  <Select value={sourceId} onValueChange={setSourceId}>
                    <SelectTrigger id="debt-source">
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
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="min-h-[42px]"
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending} className="min-h-[42px]">
              {isPending
                ? "Guardando..."
                : editingDebt
                ? "Guardar cambios"
                : "Crear deuda"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
