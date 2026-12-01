"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryIcon } from "@/components/ui/icon-picker";
import { ArrowDownRight, ArrowUpRight, ArrowLeftRight, DollarSign, Landmark, Loader2, Plus, TrendingDown, TrendingUp, Wallet as WalletIcon } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/currency";
import { localDateString } from "@/lib/utils";
import { shiftDate } from "@/lib/reports";
import { useBilleteras } from "@/hooks/use-billeteras";
import { useCreateTransaction, useTransfer } from "@/hooks/use-transactions";
import { MoneyInput, parseMoneyInput } from "@/components/ui/money-input";
import type { Wallet, WalletTransaction } from "@/lib/wallets";

const WalletDistributionChart = dynamic(
  () => import("@/components/charts/wallet-distribution-chart").then((m) => m.WalletDistributionChart),
  { ssr: false, loading: () => <div className="h-[200px] w-full animate-pulse rounded-lg bg-muted" /> }
);

function SkeletonCard() {
  return <div className="h-44 animate-pulse rounded-xl bg-muted" />;
}

function WalletCard({ wallet, currency, onOpen }: { wallet: Wallet; currency: string; onOpen: () => void }) {
  const negative = wallet.balance < 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col rounded-xl border bg-card p-5 text-left transition-all hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="flex items-center gap-3">
        <span className="rounded-lg bg-muted p-2.5">
          <CategoryIcon name={wallet.icon} color={wallet.color} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{wallet.name}</p>
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground capitalize">
            {wallet.type}
          </span>
        </div>
      </div>

      <p className="mt-4 font-mono text-3xl font-bold tabular-nums tracking-tight">
        <span className={negative ? "text-red-600" : ""}>{formatCurrency(wallet.balance, currency)}</span>
      </p>
      <p className="text-xs text-muted-foreground">Saldo actual</p>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-xs">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-muted-foreground">
            <Landmark className="h-3 w-3" />
            Inicio del día
          </p>
          <p className="mt-0.5 font-mono tabular-nums">{formatCurrency(wallet.startOfDay, currency)}</p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-muted-foreground">
            <TrendingUp className="h-3 w-3" />
            Hoy +
          </p>
          <p className="mt-0.5 font-mono tabular-nums text-green-600">+{formatCurrency(wallet.dayIncome, currency)}</p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-muted-foreground">
            <TrendingDown className="h-3 w-3" />
            Hoy −
          </p>
          <p className="mt-0.5 font-mono tabular-nums text-red-600">−{formatCurrency(wallet.dayExpense, currency)}</p>
        </div>
      </div>
    </button>
  );
}

function MovementRow({
  tx,
  currency,
  walletMap,
}: {
  tx: WalletTransaction;
  currency: string;
  walletMap: Record<string, { name: string; icon?: string; color?: string }>;
}) {
  const isIncome = tx.type === "ingreso";
  const isTransfer = !!tx.transferId;
  let peerIcon: string | undefined;
  let peerColor: string | undefined;
  if (isTransfer) {
    const parts = tx.transferId!.split("::");
    const peerId = parts[1];
    const peer = walletMap[peerId];
    peerIcon = peer?.icon;
    peerColor = peer?.color;
  }
  if (isTransfer) {
    return (
      <li className="flex items-center gap-3 rounded-lg border p-3">
        <span className="rounded-full bg-violet-100 p-1.5 text-violet-600">
          <ArrowLeftRight className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <span className="rounded bg-violet-50 px-1.5 py-0.5 text-xs font-semibold text-violet-700">Transferencia</span>
            {peerIcon && <CategoryIcon name={peerIcon} color={peerColor} className="h-4 w-4" />}
            <span className="truncate">{walletMap[tx.transferId!.split("::")[1]]?.name ?? "Billetera"}</span>
          </p>
          <p className="text-xs text-muted-foreground">{formatDate(tx.date)}</p>
        </div>
        <p className="font-mono text-sm font-semibold tabular-nums text-violet-600">
          {tx.type === "ingreso" ? "+" : "−"}
          {formatCurrency(tx.amountBase, currency)}
        </p>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 rounded-lg border p-3">
      <span
        className={`rounded-full p-1.5 ${isIncome ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"}`}
      >
        {isIncome ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{tx.note || tx.categoryName || "Sin descripción"}</p>
        <p className="text-xs text-muted-foreground">{formatDate(tx.date)}</p>
      </div>
      <p className={`font-mono text-sm font-semibold tabular-nums ${isIncome ? "text-green-600" : "text-red-600"}`}>
        {isIncome ? "+" : "−"}
        {formatCurrency(tx.amountBase, currency)}
      </p>
    </li>
  );
}

function MovementsDialog({
  wallet,
  currency,
  today,
  walletMap,
  onClose,
  onAdjust,
}: {
  wallet: Wallet | null;
  currency: string;
  today: string;
  walletMap: Record<string, { name: string; icon?: string; color?: string }>;
  onClose: () => void;
  onAdjust: (wallet: Wallet) => void;
}) {
  const weekStart = today ? shiftDate(today, -6) : "";

  const sections = wallet
    ? [
        { label: "Hoy", items: wallet.transactions.filter((t) => t.date === today).slice().reverse() },
        { label: "Esta semana", items: wallet.transactions.filter((t) => t.date >= weekStart && t.date < today).slice().reverse() },
      ]
    : [];

  return (
    <Dialog open={wallet !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle>Movimientos — {wallet?.name}</DialogTitle>
          <p className="text-xs text-muted-foreground">
            Hoy y esta semana. Para ver el resto, revisa{" "}
            <Link href="/dashboard/transacciones" className="text-primary hover:underline">
              Transacciones
            </Link>
            .
          </p>
        </DialogHeader>
        {wallet && (
          <div className="space-y-4">
            <div className="rounded-lg bg-muted p-4">
              <p className="text-xs text-muted-foreground">Resumen del día · {formatDate(today)}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-xs text-muted-foreground">Inicio del día</p>
                  <p className="font-mono text-sm font-semibold tabular-nums">
                    {formatCurrency(wallet.startOfDay, currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Variación</p>
                  <p className={`font-mono text-sm font-semibold tabular-nums ${
                    wallet.dayIncome - wallet.dayExpense < 0 ? "text-red-600" : "text-green-600"
                  }`}>
                    {wallet.dayIncome - wallet.dayExpense >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(wallet.dayIncome - wallet.dayExpense), currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Saldo actual</p>
                  <p className={`font-mono text-sm font-semibold tabular-nums ${
                    wallet.balance < 0 ? "text-red-600" : ""
                  }`}>
                    {formatCurrency(wallet.balance, currency)}
                  </p>
                </div>
              </div>
            </div>
            <Button variant="outline" className="w-full" onClick={() => wallet && onAdjust(wallet)}>
              Ajustar saldo
            </Button>
            {sections.every((s) => s.items.length === 0) ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Sin movimientos esta semana</p>
            ) : (
              <div className="space-y-5">
                {sections.map((section) =>
                  section.items.length > 0 ? (
                    <div key={section.label}>
                      <h3 className="mb-2 text-sm font-semibold">
                        {section.label}{" "}
                        <span className="font-normal text-muted-foreground">({section.items.length})</span>
                      </h3>
                      <ul className="space-y-2">
                        {section.items.map((tx) => (
                          <MovementRow key={tx.id} tx={tx} currency={currency} walletMap={walletMap} />
                        ))}
                      </ul>
                    </div>
                  ) : null
                )}
              </div>
            )}
          </div>
        )}
        {wallet && (
          <div className="pt-2">
            <Button variant="outline" className="w-full" onClick={() => onAdjust(wallet)}>
              <Landmark className="mr-2 h-4 w-4" />
              Ajustar saldo
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({
  open,
  onOpenChange,
  wallets,
  currency,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallets: Wallet[];
  currency: string;
  today: string;
}) {
  const transfer = useTransfer();
  const [amount, setAmount] = useState("");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [date, setDate] = useState(() => localDateString());
  const [note, setNote] = useState("");

  const fromWallet = wallets.find((w) => w.id === fromId);
  const toWallet = wallets.find((w) => w.id === toId);

  const reset = () => {
    setAmount("");
    setFromId("");
    setToId("");
    setDate(localDateString());
    setNote("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseMoneyInput(amount);
    if (!fromId || !toId || value <= 0) return;
    transfer.mutate(
      { amountOriginal: value, currencyOriginal: currency, fromSourceId: fromId, toSourceId: toId, date, note: note || undefined },
      { onSuccess: () => { reset(); onOpenChange(false); } }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transferir entre billeteras</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="transfer-amount">Monto</Label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <MoneyInput id="transfer-amount" placeholder="0.00" value={amount} onChange={setAmount} className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-from">Desde</Label>
            <div className="flex items-center gap-2">
              {fromWallet && <CategoryIcon name={fromWallet.icon} color={fromWallet.color} className="h-5 w-5 shrink-0" />}
              <Select value={fromId} onValueChange={setFromId}>
                <SelectTrigger id="transfer-from"><SelectValue placeholder="Billetera de origen" /></SelectTrigger>
                <SelectContent>
                  {wallets.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      <span className="flex items-center gap-2">
                        <CategoryIcon name={w.icon} color={w.color} className="h-4 w-4" />
                        {w.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-to">Hacia</Label>
            <div className="flex items-center gap-2">
              {toWallet && <CategoryIcon name={toWallet.icon} color={toWallet.color} className="h-5 w-5 shrink-0" />}
              <Select value={toId} onValueChange={setToId}>
                <SelectTrigger id="transfer-to"><SelectValue placeholder="Billetera de destino" /></SelectTrigger>
                <SelectContent>
                  {wallets.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      <span className="flex items-center gap-2">
                        <CategoryIcon name={w.icon} color={w.color} className="h-4 w-4" />
                        {w.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-date">Fecha</Label>
            <Input id="transfer-date" type="date" value={date} max={localDateString()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="transfer-note">Nota (opcional)</Label>
            <Input id="transfer-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: pago de deuda" />
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={transfer.isPending}>
              {transfer.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Transferir
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdjustDialog({
  open,
  onOpenChange,
  wallet,
  currency,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallet: Wallet | null;
  currency: string;
  today: string;
}) {
  const createTx = useCreateTransaction();
  const [newBalance, setNewBalance] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet) return;
    const target = parseMoneyInput(newBalance);
    const diff = target - wallet.balance;
    if (Math.abs(diff) < 0.01) return;
    createTx.mutate(
      {
        type: diff >= 0 ? "ingreso" : "gasto",
        amountOriginal: Math.abs(Math.round(diff * 100) / 100),
        currencyOriginal: currency,
        sourceId: wallet.id,
        date: today,
        note: "Ajuste de saldo",
      },
      { onSuccess: () => onOpenChange(false) }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar saldo — {wallet?.name}</DialogTitle>
        </DialogHeader>
        {wallet && (
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-lg bg-muted p-3 text-sm">
              Saldo actual: <span className="font-mono font-semibold">{formatCurrency(wallet.balance, currency)}</span>
            </div>
            <div className="space-y-2">
              <Label htmlFor="adjust-balance">Nuevo saldo</Label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <MoneyInput id="adjust-balance" placeholder="0.00" value={newBalance} onChange={(raw) => setNewBalance(raw)} className="pl-9" />
              </div>
              <p className="text-xs text-muted-foreground">
                Se registrará un {wallet.balance > parseMoneyInput(newBalance) ? "gasto" : "ingreso"} de ajuste por la diferencia.
              </p>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={createTx.isPending}>
                {createTx.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar ajuste
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function BilleterasPage() {
  const { data, isLoading } = useBilleteras();
  const [selected, setSelected] = useState<Wallet | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [adjustWallet, setAdjustWallet] = useState<Wallet | null>(null);

  const currency = data?.currencyBase ?? "COP";
  const today = data?.today ?? "";
  const wallets = data?.wallets ?? [];
  const total = wallets.reduce((acc, w) => acc + w.balance, 0);
  const walletMap = Object.fromEntries(wallets.map((w) => [w.id, { name: w.name, icon: w.icon, color: w.color }]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Billeteras</h1>
          <p className="text-muted-foreground">Saldos de tus medios de pago</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setTransferOpen(true)}>
            <ArrowLeftRight className="mr-2 h-4 w-4" />
            Transferir
          </Button>
          <Link href="/dashboard/fuentes">
            <Button variant="outline">
              <Plus className="mr-2 h-4 w-4" />
              Gestionar medios de pago
            </Button>
          </Link>
        </div>
      </div>

      <div className="rounded-xl bg-gradient-to-br from-primary via-primary/80 to-primary/60 p-6 text-primary-foreground shadow-md">
        <div>
          <p className="flex items-center gap-2 text-sm opacity-90">
            <WalletIcon className="h-4 w-4" />
            Saldo total
          </p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">
            {isLoading ? "—" : formatCurrency(total, currency)}
          </p>
          <p className="mt-1 text-xs opacity-80">
            {wallets.length} billetera{wallets.length === 1 ? "" : "s"} · inicio del día + movimientos de hoy
          </p>
        </div>
      </div>

      {!isLoading && wallets.length >= 2 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Distribución por billetera</CardTitle>
          </CardHeader>
          <CardContent>
            <WalletDistributionChart
              wallets={wallets.map((w) => ({
                id: w.id,
                name: w.name,
                type: w.type,
                icon: w.icon,
                color: w.color,
                balance: w.balance,
              }))}
              currencyBase={currency}
            />
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : wallets.length === 0 ? (
        <div className="rounded-xl border py-16 text-center text-muted-foreground">
          <p>No hay medios de pago activos.</p>
          <Link href="/dashboard/fuentes" className="mt-2 inline-block text-primary underline underline-offset-4">
            Crea uno en Medios de Pago
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet) => (
            <WalletCard key={wallet.id} wallet={wallet} currency={currency} onOpen={() => setSelected(wallet)} />
          ))}
        </div>
      )}

      <MovementsDialog wallet={selected} currency={currency} today={today} walletMap={walletMap} onClose={() => setSelected(null)} onAdjust={(w) => setAdjustWallet(w)} />
      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} wallets={wallets} currency={currency} today={today} />
      <AdjustDialog open={adjustWallet !== null} onOpenChange={(o) => !o && setAdjustWallet(null)} wallet={adjustWallet} currency={currency} today={today} />
    </div>
  );
}