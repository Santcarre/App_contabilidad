"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MobileActions,
  MobileCard,
  MobileList,
} from "@/components/layout/mobile-list";
import { DebtFormDialog } from "@/components/debts/debt-form-dialog";
import { DebtPaymentDialog } from "@/components/debts/debt-payment-dialog";
import {
  DebtDetailDialog,
  DueStatusBadge,
} from "@/components/debts/debt-detail-dialog";
import {
  useDebts,
  useDeleteDebt,
  useDeleteDebtPayment,
  type EnrichedDebtPayment,
} from "@/hooks/use-debts";
import { useConfig } from "@/hooks/use-config";
import { formatCurrency } from "@/lib/utils";
import { formatDate } from "@/lib/currency";
import { exportToCSV } from "@/utils/export";
import {
  countDueAlertsByDirection,
  type DebtDirection,
  type DebtSummary,
} from "@/lib/debts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Download,
  Eye,
  HandCoins,
  Pencil,
  Plus,
  Scale,
  Trash2,
} from "lucide-react";

type StatusFilter = "activa" | "pagada" | "todas";
type ActiveTab = "pagar" | "cobrar" | "abonos";

function DebtCard({
  debt,
  currencyBase,
  onPay,
  onDetail,
  onEdit,
  onDelete,
}: {
  debt: DebtSummary;
  currencyBase: string;
  onPay: (d: DebtSummary) => void;
  onDetail: (d: DebtSummary) => void;
  onEdit: (d: DebtSummary) => void;
  onDelete: (d: DebtSummary) => void;
}) {
  const showBase = debt.currencyOriginal !== currencyBase;
  const isReceivable = debt.direction === "me_deben";
  const canPay = debt.status === "activa" && debt.remainingPrincipal > 0;

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base truncate">
              {debt.counterparty}
            </CardTitle>
            {debt.description && (
              <p className="text-xs text-muted-foreground truncate mt-0.5">
                {debt.description}
              </p>
            )}
          </div>
          <div className="flex-shrink-0">
            <DueStatusBadge debt={debt} />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div>
          <p className="text-xs text-muted-foreground">Saldo pendiente</p>
          <p
            className={`text-xl font-bold break-words ${
              debt.status === "pagada"
                ? "text-green-600"
                : isReceivable
                ? "text-green-600"
                : "text-red-600"
            }`}
          >
            {formatCurrency(debt.remainingPrincipal, debt.currencyOriginal)}
          </p>
          {showBase && (
            <p className="text-xs text-muted-foreground">
              ≈ {formatCurrency(debt.remainingBase, currencyBase)}
            </p>
          )}
          <p className="text-xs text-muted-foreground mt-1">
            Abonado {formatCurrency(debt.paidPrincipal, debt.currencyOriginal)}{" "}
            de {formatCurrency(debt.principalOriginal, debt.currencyOriginal)}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Progreso</span>
            <span className="font-medium text-foreground">
              {debt.progressPct}%
            </span>
          </div>
          <Progress value={debt.progressPct} />
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {debt.totalInstallments != null && (
            <span>
              Cuotas: {debt.paidInstallments} / {debt.totalInstallments}
            </span>
          )}
          {debt.interestRate != null && (
            <span>Interés: {debt.interestRate}%/mes</span>
          )}
          {debt.paidInterest > 0 && (
            <span>
              Intereses pagados:{" "}
              {formatCurrency(debt.paidInterest, debt.currencyOriginal)}
            </span>
          )}
          {debt.dueDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Vence: {formatDate(debt.dueDate)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canPay && (
            <Button
              size="sm"
              className="min-h-[40px] flex-1"
              onClick={() => onPay(debt)}
            >
              <HandCoins className="mr-1.5 h-4 w-4" />
              {isReceivable ? "Registrar cobro" : "Abonar"}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="min-h-[40px]"
            onClick={() => onDetail(debt)}
          >
            <Eye className="mr-1.5 h-4 w-4" />
            Detalle
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10"
            aria-label={`Editar deuda ${debt.counterparty}`}
            onClick={() => onEdit(debt)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 text-red-600 hover:text-red-700"
            aria-label={`Eliminar deuda ${debt.counterparty}`}
            onClick={() => onDelete(debt)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function DeudasPage() {
  const { data, isLoading, isError } = useDebts();
  const { data: config } = useConfig();
  const deleteDebt = useDeleteDebt();
  const deletePayment = useDeleteDebtPayment();

  const [activeTab, setActiveTab] = useState<ActiveTab>("pagar");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("activa");
  const [paymentDebtFilter, setPaymentDebtFilter] = useState<string>("all");
  const [paymentDirectionFilter, setPaymentDirectionFilter] =
    useState<string>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtSummary | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentInitialDebtId, setPaymentInitialDebtId] = useState<
    string | null
  >(null);
  const [detailDebtId, setDetailDebtId] = useState<string | null>(null);
  const [confirmDeleteDebt, setConfirmDeleteDebt] =
    useState<DebtSummary | null>(null);
  const [confirmDeletePayment, setConfirmDeletePayment] =
    useState<EnrichedDebtPayment | null>(null);

  const debts = useMemo(() => data?.debts ?? [], [data]);
  const payments = useMemo(() => data?.payments ?? [], [data]);
  const currencyBase = data?.currencyBase ?? config?.currencyBase ?? "COP";
  const activeCurrencies = config?.currencies ?? [currencyBase];
  const summary = data?.summary ?? {
    totalPayable: 0,
    totalReceivable: 0,
    netDebts: 0,
    activeCount: 0,
    overdueCount: 0,
    dueSoonCount: 0,
  };

  const activeDebts = useMemo(
    () =>
      debts.filter((d) => d.status === "activa" && d.remainingPrincipal > 0),
    [debts]
  );

  const payableActiveCount = useMemo(
    () =>
      debts.filter((d) => d.direction === "debo" && d.status === "activa")
        .length,
    [debts]
  );
  const receivableActiveCount = useMemo(
    () =>
      debts.filter((d) => d.direction === "me_deben" && d.status === "activa")
        .length,
    [debts]
  );
  const payableAlerts = useMemo(
    () => countDueAlertsByDirection(debts, "debo"),
    [debts]
  );
  const receivableAlerts = useMemo(
    () => countDueAlertsByDirection(debts, "me_deben"),
    [debts]
  );

  function filterByDirectionAndStatus(direction: DebtDirection) {
    return debts.filter((d) => {
      if (d.direction !== direction) return false;
      if (statusFilter === "activa") return d.status === "activa";
      if (statusFilter === "pagada") return d.status === "pagada";
      return true;
    });
  }

  const payableDebts = useMemo(
    () => filterByDirectionAndStatus("debo"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debts, statusFilter]
  );
  const receivableDebts = useMemo(
    () => filterByDirectionAndStatus("me_deben"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debts, statusFilter]
  );

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (paymentDebtFilter !== "all" && p.debtId !== paymentDebtFilter) {
        return false;
      }
      if (
        paymentDirectionFilter !== "all" &&
        p.debtDirection !== paymentDirectionFilter
      ) {
        return false;
      }
      return true;
    });
  }, [payments, paymentDebtFilter, paymentDirectionFilter]);

  const detailDebt = useMemo(
    () => debts.find((d) => d.id === detailDebtId) ?? null,
    [debts, detailDebtId]
  );

  function openNewDebt() {
    setEditingDebt(null);
    setFormOpen(true);
  }

  function openEditDebt(d: DebtSummary) {
    setEditingDebt(d);
    setFormOpen(true);
  }

  function openPaymentDialog(debtId: string | null = null) {
    setPaymentInitialDebtId(debtId);
    setPaymentOpen(true);
  }

  function handleExportPayments() {
    const headers = [
      "Fecha",
      "Deuda",
      "Tipo",
      "Capital",
      "Interés",
      "Total",
      "Moneda",
      `Total (${currencyBase})`,
      "Medio de pago",
      "Nota",
    ];
    const rows = filteredPayments.map((p: EnrichedDebtPayment) => [
      p.date,
      p.debtCounterparty,
      p.debtDirection === "debo" ? "Pago realizado" : "Cobro recibido",
      p.principalPortion,
      p.interestPortion,
      p.amountOriginal,
      p.currencyOriginal,
      p.amountBase,
      p.sourceName || "Solo historial",
      p.note || "",
    ]);
    exportToCSV("abonos-deuda.csv", headers, rows);
  }

  async function handleConfirmDeleteDebt() {
    if (!confirmDeleteDebt) return;
    try {
      await deleteDebt.mutateAsync(confirmDeleteDebt.id);
      if (detailDebtId === confirmDeleteDebt.id) setDetailDebtId(null);
      setConfirmDeleteDebt(null);
    } catch {
      // Handled in mutation toast
    }
  }

  async function handleConfirmDeletePayment() {
    if (!confirmDeletePayment) return;
    try {
      await deletePayment.mutateAsync(confirmDeletePayment.id);
      setConfirmDeletePayment(null);
    } catch {
      // Handled in mutation toast
    }
  }

  function renderStatusFilters() {
    const options: Array<{ value: StatusFilter; label: string }> = [
      { value: "activa", label: "Activas" },
      { value: "pagada", label: "Pagadas" },
      { value: "todas", label: "Todas" },
    ];
    return (
      <div className="flex flex-wrap items-center gap-2">
        {options.map((opt) => (
          <Button
            key={opt.value}
            type="button"
            variant={statusFilter === opt.value ? "default" : "outline"}
            size="sm"
            className="min-h-[38px]"
            onClick={() => setStatusFilter(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>
    );
  }

  function renderDebtGrid(items: DebtSummary[], direction: DebtDirection) {
    if (isLoading) {
      return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-lg border bg-muted"
            />
          ))}
        </div>
      );
    }

    if (items.length === 0) {
      return (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              {direction === "debo"
                ? "No hay deudas por pagar en este estado."
                : "No hay deudas por cobrar en este estado."}
            </p>
            <Button variant="outline" onClick={openNewDebt}>
              <Plus className="mr-2 h-4 w-4" />
              Registrar deuda
            </Button>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((d) => (
          <DebtCard
            key={d.id}
            debt={d}
            currencyBase={currencyBase}
            onPay={(item) => openPaymentDialog(item.id)}
            onDetail={(item) => setDetailDebtId(item.id)}
            onEdit={openEditDebt}
            onDelete={setConfirmDeleteDebt}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Deudas
          </h1>
          <p className="text-muted-foreground">
            Controla lo que debes, lo que te deben y tus abonos
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="min-h-[42px]"
            disabled={activeDebts.length === 0}
            onClick={() => openPaymentDialog(null)}
          >
            <HandCoins className="mr-2 h-4 w-4" />
            Registrar abono
          </Button>
          <Button className="min-h-[42px]" onClick={openNewDebt}>
            <Plus className="mr-2 h-4 w-4" />
            Nueva deuda
          </Button>
        </div>
      </div>

      {isError && !isLoading && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Error al cargar las deudas. Intenta recargar la página.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Por pagar</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <div className="h-8 w-32 animate-pulse rounded bg-muted" />
            ) : (
              <div className="text-2xl font-bold text-red-600 break-words">
                {formatCurrency(summary.totalPayable, currencyBase)}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>
                {payableActiveCount}{" "}
                {payableActiveCount === 1 ? "activa" : "activas"}
              </span>
              {payableAlerts.overdueCount > 0 && (
                <Badge variant="destructive">
                  {payableAlerts.overdueCount} vencida
                  {payableAlerts.overdueCount === 1 ? "" : "s"}
                </Badge>
              )}
              {payableAlerts.dueSoonCount > 0 && (
                <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100">
                  {payableAlerts.dueSoonCount} por vencer
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Por cobrar</CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <div className="h-8 w-32 animate-pulse rounded bg-muted" />
            ) : (
              <div className="text-2xl font-bold text-green-600 break-words">
                {formatCurrency(summary.totalReceivable, currencyBase)}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>
                {receivableActiveCount}{" "}
                {receivableActiveCount === 1 ? "activa" : "activas"}
              </span>
              {receivableAlerts.overdueCount > 0 && (
                <Badge variant="destructive">
                  {receivableAlerts.overdueCount} vencida
                  {receivableAlerts.overdueCount === 1 ? "" : "s"}
                </Badge>
              )}
              {receivableAlerts.dueSoonCount > 0 && (
                <Badge className="bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100">
                  {receivableAlerts.dueSoonCount} por vencer
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Balance de deudas
            </CardTitle>
            <Scale className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <div className="h-8 w-32 animate-pulse rounded bg-muted" />
            ) : (
              <div
                className={`text-2xl font-bold break-words ${
                  summary.netDebts >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatCurrency(summary.netDebts, currencyBase)}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Por cobrar − Por pagar
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as ActiveTab)}
        className="space-y-4"
      >
        <TabsList className="w-full h-auto flex-wrap justify-start gap-1 sm:w-auto sm:h-11 sm:flex-nowrap">
          <TabsTrigger value="pagar" className="min-h-[40px]">
            Por pagar
          </TabsTrigger>
          <TabsTrigger value="cobrar" className="min-h-[40px]">
            Por cobrar
          </TabsTrigger>
          <TabsTrigger value="abonos" className="min-h-[40px]">
            Abonos-Deuda
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pagar" className="space-y-4">
          {renderStatusFilters()}
          {renderDebtGrid(payableDebts, "debo")}
        </TabsContent>

        <TabsContent value="cobrar" className="space-y-4">
          {renderStatusFilters()}
          {renderDebtGrid(receivableDebts, "me_deben")}
        </TabsContent>

        <TabsContent value="abonos" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle>Abonos-Deuda</CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">
                    Historial consolidado de pagos realizados y cobros recibidos
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[40px]"
                  disabled={filteredPayments.length === 0}
                  onClick={handleExportPayments}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Exportar CSV
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  value={paymentDebtFilter}
                  onValueChange={setPaymentDebtFilter}
                >
                  <SelectTrigger aria-label="Filtrar por deuda">
                    <SelectValue placeholder="Todas las deudas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las deudas</SelectItem>
                    {debts.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.counterparty}
                        {d.description ? ` — ${d.description}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={paymentDirectionFilter}
                  onValueChange={setPaymentDirectionFilter}
                >
                  <SelectTrigger aria-label="Filtrar por tipo de abono">
                    <SelectValue placeholder="Todos los tipos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="debo">Pagos realizados</SelectItem>
                    <SelectItem value="me_deben">Cobros recibidos</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {filteredPayments.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No hay abonos registrados con los filtros seleccionados.
                </p>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Deuda</TableHead>
                          <TableHead>Tipo</TableHead>
                          <TableHead className="text-right">Capital</TableHead>
                          <TableHead className="text-right">Interés</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead>Medio de pago</TableHead>
                          <TableHead>Nota</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredPayments.map((p) => {
                          const isPaymentOut = p.debtDirection === "debo";
                          return (
                            <TableRow key={p.id}>
                              <TableCell className="whitespace-nowrap">
                                {formatDate(p.date)}
                              </TableCell>
                              <TableCell className="font-medium">
                                {p.debtCounterparty}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    isPaymentOut ? "destructive" : "secondary"
                                  }
                                >
                                  {isPaymentOut
                                    ? "Pago realizado"
                                    : "Cobro recibido"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {formatCurrency(
                                  p.principalPortion,
                                  p.currencyOriginal
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {formatCurrency(
                                  p.interestPortion,
                                  p.currencyOriginal
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono font-semibold">
                                {formatCurrency(
                                  p.amountOriginal,
                                  p.currencyOriginal
                                )}
                              </TableCell>
                              <TableCell>
                                {p.sourceName || "Solo historial"}
                              </TableCell>
                              <TableCell className="max-w-[180px] truncate">
                                {p.note || "—"}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-red-600 hover:text-red-700"
                                  aria-label="Eliminar abono"
                                  disabled={deletePayment.isPending}
                                  onClick={() => setConfirmDeletePayment(p)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  <MobileList>
                    {filteredPayments.map((p) => {
                      const isPaymentOut = p.debtDirection === "debo";
                      return (
                        <MobileCard key={p.id}>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-sm truncate">
                                {p.debtCounterparty}
                              </span>
                              <Badge
                                variant={
                                  isPaymentOut ? "destructive" : "secondary"
                                }
                              >
                                {isPaymentOut ? "Pago" : "Cobro"}
                              </Badge>
                            </div>
                            <p className="text-base font-bold font-mono">
                              {formatCurrency(
                                p.amountOriginal,
                                p.currencyOriginal
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Capital:{" "}
                              {formatCurrency(
                                p.principalPortion,
                                p.currencyOriginal
                              )}
                              {p.interestPortion > 0
                                ? ` · Interés: ${formatCurrency(
                                    p.interestPortion,
                                    p.currencyOriginal
                                  )}`
                                : ""}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(p.date)} ·{" "}
                              {p.sourceName || "Solo historial"}
                            </p>
                            {p.note && (
                              <p className="text-xs text-muted-foreground truncate">
                                {p.note}
                              </p>
                            )}
                          </div>
                          <MobileActions>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-11 w-11 text-red-600 hover:text-red-700"
                              aria-label="Eliminar abono"
                              disabled={deletePayment.isPending}
                              onClick={() => setConfirmDeletePayment(p)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </MobileActions>
                        </MobileCard>
                      );
                    })}
                  </MobileList>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DebtFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingDebt={editingDebt}
        defaultDirection={activeTab === "cobrar" ? "me_deben" : "debo"}
        currencyBase={currencyBase}
        activeCurrencies={activeCurrencies}
      />

      <DebtPaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        debts={debts}
        initialDebtId={paymentInitialDebtId}
        currencyBase={currencyBase}
      />

      <DebtDetailDialog
        debt={detailDebt}
        payments={payments}
        currencyBase={currencyBase}
        onClose={() => setDetailDebtId(null)}
        onAddPayment={(id) => {
          setDetailDebtId(null);
          openPaymentDialog(id);
        }}
        onDeletePayment={(payment) => setConfirmDeletePayment(payment)}
        isDeletingPayment={deletePayment.isPending}
      />

      <Dialog
        open={Boolean(confirmDeleteDebt)}
        onOpenChange={(o) => !o && !deleteDebt.isPending && setConfirmDeleteDebt(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar deuda</DialogTitle>
            <DialogDescription>
              {confirmDeleteDebt && confirmDeleteDebt.paidInstallments > 0 ? (
                <>
                  La deuda con{" "}
                  <span className="font-semibold text-foreground">
                    {confirmDeleteDebt.counterparty}
                  </span>{" "}
                  tiene {confirmDeleteDebt.paidInstallments}{" "}
                  {confirmDeleteDebt.paidInstallments === 1
                    ? "abono registrado"
                    : "abonos registrados"}
                  . Elimina primero sus abonos o edítala para marcarla como
                  cancelada.
                </>
              ) : (
                <>
                  ¿Seguro que deseas eliminar la deuda con{" "}
                  <span className="font-semibold text-foreground">
                    {confirmDeleteDebt?.counterparty}
                  </span>
                  ?
                  {confirmDeleteDebt?.initialTransactionId
                    ? " También se eliminará el movimiento inicial vinculado en tu billetera."
                    : ""}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteDebt(null)}
              disabled={deleteDebt.isPending}
              className="min-h-[40px]"
            >
              {confirmDeleteDebt && confirmDeleteDebt.paidInstallments > 0
                ? "Cerrar"
                : "Cancelar"}
            </Button>
            {confirmDeleteDebt && confirmDeleteDebt.paidInstallments > 0 ? (
              <Button
                onClick={() => {
                  const target = confirmDeleteDebt;
                  setConfirmDeleteDebt(null);
                  openEditDebt(target);
                }}
                className="min-h-[40px]"
              >
                Editar deuda
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={handleConfirmDeleteDebt}
                disabled={deleteDebt.isPending}
                className="min-h-[40px]"
              >
                {deleteDebt.isPending ? "Eliminando..." : "Eliminar deuda"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(confirmDeletePayment)}
        onOpenChange={(o) =>
          !o && !deletePayment.isPending && setConfirmDeletePayment(null)
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar abono</DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas eliminar el abono de{" "}
              <span className="font-semibold text-foreground">
                {confirmDeletePayment
                  ? formatCurrency(
                      confirmDeletePayment.amountOriginal,
                      confirmDeletePayment.currencyOriginal
                    )
                  : ""}
              </span>{" "}
              asociado a{" "}
              <span className="font-semibold text-foreground">
                {confirmDeletePayment?.debtCounterparty}
              </span>
              ? Se revertirá su movimiento en billetera si fue registrado y se
              recalculará el saldo pendiente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmDeletePayment(null)}
              disabled={deletePayment.isPending}
              className="min-h-[40px]"
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDeletePayment}
              disabled={deletePayment.isPending}
              className="min-h-[40px]"
            >
              {deletePayment.isPending ? "Eliminando..." : "Confirmar eliminación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
