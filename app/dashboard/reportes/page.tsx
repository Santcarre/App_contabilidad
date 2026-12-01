"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Download, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Minus, Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { useReport } from "@/hooks/use-reports";
import { useRouter, useSearchParams } from "next/navigation";
import { subMonths, addMonths } from "date-fns";
import dynamic from "next/dynamic";
import { exportToCSV } from "@/utils/export";
import { getColorValue } from "@/lib/color-map";
import { Switch } from "@/components/ui/switch";
import { NetWorthCard } from "@/components/debts/net-worth-card";

const TREND_SERIES = [
  { key: "income", label: "Ingresos", color: "#22c55e" },
  { key: "expense", label: "Gastos", color: "#ef4444" },
  { key: "balance", label: "Balance", color: "#3b82f6" },
] as const;

type TrendSeriesKey = (typeof TREND_SERIES)[number]["key"];

const MonthlyTrendChart = dynamic(
  () => import("@/components/charts/monthly-trend-chart").then((m) => m.MonthlyTrendChart),
  { ssr: false, loading: () => <div className="h-[280px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const SavingsRateChart = dynamic(
  () => import("@/components/charts/savings-rate-chart").then((m) => m.SavingsRateChart),
  { ssr: false, loading: () => <div className="h-[260px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const DonutBreakdownChart = dynamic(
  () => import("@/components/charts/donut-breakdown-chart").then((m) => m.DonutBreakdownChart),
  { ssr: false, loading: () => <div className="h-[290px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const CategoryTrendChart = dynamic(
  () => import("@/components/charts/category-trend-chart").then((m) => m.CategoryTrendChart),
  { ssr: false, loading: () => <div className="h-[280px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const WalletDistributionChart = dynamic(
  () => import("@/components/charts/wallet-distribution-chart").then((m) => m.WalletDistributionChart),
  { ssr: false, loading: () => <div className="h-[220px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const BudgetVsActualChart = dynamic(
  () => import("@/components/charts/budget-vs-actual-chart").then((m) => m.BudgetVsActualChart),
  { ssr: false, loading: () => <div className="h-[240px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const DailyBalanceChart = dynamic(
  () => import("@/components/charts/daily-balance-chart").then((m) => m.DailyBalanceChart),
  { ssr: false, loading: () => <div className="h-[280px] w-full animate-pulse rounded-lg bg-muted" /> }
);
const WeekdaySpendingChart = dynamic(
  () => import("@/components/charts/weekday-spending-chart").then((m) => m.WeekdaySpendingChart),
  { ssr: false, loading: () => <div className="h-[260px] w-full animate-pulse rounded-lg bg-muted" /> }
);

function parseMonthParam(value: string | null): string {
  if (value && /^\d{4}-\d{2}$/.test(value)) return value;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function EmptyState({ message, action }: { message: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Calendar className="h-10 w-10 text-muted-foreground/40 mb-3" />
      <p className="text-sm text-muted-foreground">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const BUDGET_STATUS_LABELS: Record<"ok" | "warning" | "exceeded", string> = {
  ok: "En meta",
  warning: "En alerta",
  exceeded: "Excedido",
};

export default function ReportesPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-muted-foreground">Cargando...</div>}>
      <ReportesContent />
    </Suspense>
  );
}

function ReportesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState("resumen");
  const [month, setMonth] = useState(() => parseMonthParam(searchParams.get("month")));
  const [type, setType] = useState<"gasto" | "ingreso">("gasto");
  const [visibleSeries, setVisibleSeries] = useState<Record<TrendSeriesKey, boolean>>({
    income: true,
    expense: true,
    balance: false,
  });

  const toggleSeries = (key: TrendSeriesKey) => {
    setVisibleSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const anySeriesVisible = TREND_SERIES.some((s) => visibleSeries[s.key]);

  useEffect(() => {
    const urlMonth = searchParams.get("month");
    if (urlMonth && /^\d{4}-\d{2}$/.test(urlMonth) && urlMonth !== month) {
      setMonth(urlMonth);
    }
  }, [searchParams, month]);

  const updateMonth = (next: string) => {
    setMonth(next);
    router.replace(`/dashboard/reportes?month=${next}`, { scroll: false });
  };

  const { data: report, isLoading, isError } = useReport(month, type);
  const currencyBase = report?.currencyBase ?? "COP";

  const trend = report?.trend ?? [];
  const savingsRateTrend = report?.savingsRateTrend ?? [];
  const categoryMonthlyTrend = report?.categoryMonthlyTrend ?? { series: [], points: [] };
  const budgetVsActual = report?.budgetVsActual ?? [];
  const walletBalances = report?.walletBalances ?? [];
  const weekdaySpending = report?.weekdaySpending ?? [];

  const navigateMonth = (direction: "prev" | "next") => {
    const [year, m] = month.split("-").map(Number);
    const base = new Date(year, m - 1, 1);
    const next = direction === "prev" ? subMonths(base, 1) : addMonths(base, 1);
    updateMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleExport = () => {
    if (!report) return;
    const base = report.currencyBase;
    if (activeTab === "resumen") {
      const rateByMonth = new Map(savingsRateTrend.map((s) => [s.month, s.savingsRate]));
      exportToCSV(
        `resumen-${month}.csv`,
        ["Mes", "Ingresos", "Gastos", "Balance", "Tasa ahorro %"],
        trend.map((t) => {
          const rate = rateByMonth.get(t.month);
          return [
            t.month,
            formatCurrency(t.income, base),
            formatCurrency(t.expense, base),
            formatCurrency(t.balance, base),
            rate === null || rate === undefined ? "" : `${rate}%`,
          ];
        })
      );
    } else if (activeTab === "categorias") {
      exportToCSV(
        `categorias-${month}.csv`,
        ["Categoría", "Total", "Cantidad", "%"],
        report.categoryBreakdown.map((c) => [c.name, formatCurrency(c.total, base), c.count, `${c.percentage}%`])
      );
    } else if (activeTab === "fuentes") {
      exportToCSV(
        `fuentes-${month}.csv`,
        ["Medio de pago", "Total", "Cantidad", "%"],
        report.sourceBreakdown.map((s) => [s.name, formatCurrency(s.total, base), s.count, `${s.percentage}%`])
      );
    } else if (activeTab === "presupuestos") {
      exportToCSV(
        `presupuestos-${month}.csv`,
        ["Categoría", "Límite", "Gastado", "Restante", "%", "Estado"],
        budgetVsActual.map((b) => [
          b.categoryName,
          formatCurrency(b.limit, base),
          formatCurrency(b.spent, base),
          formatCurrency(b.remaining, base),
          `${b.percentage}%`,
          BUDGET_STATUS_LABELS[b.status],
        ])
      );
    } else {
      exportToCSV(
        `tendencia-${month}.csv`,
        ["Fecha", "Balance acumulado"],
        report.dailyBalance.map((d) => [d.date, formatCurrency(d.balance, base)])
      );
    }
  };

  const budgetCounts = {
    ok: budgetVsActual.filter((b) => b.status === "ok").length,
    warning: budgetVsActual.filter((b) => b.status === "warning").length,
    exceeded: budgetVsActual.filter((b) => b.status === "exceeded").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Reportes</h1>
          <p className="text-muted-foreground">Visualiza y analiza tus finanzas</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigateMonth("prev")} aria-label="Mes anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <input
            type="month"
            value={month}
            aria-label="Seleccionar mes"
            onChange={(e) => {
              if (e.target.value) updateMonth(e.target.value);
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
          <Button variant="outline" size="sm" onClick={() => navigateMonth("next")} aria-label="Mes siguiente">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={!report || isLoading}>
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Cargando reportes...
        </div>
      )}

      {isError && !isLoading && (
        <div className="flex items-center justify-center py-16 text-red-600">
          Error al cargar los reportes. Intenta de nuevo.
        </div>
      )}

      {report && !isLoading && (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="w-full h-auto flex-wrap justify-start gap-1 sm:w-auto sm:h-11 sm:flex-nowrap">
            <TabsTrigger value="resumen" className="min-h-[38px]">Resumen</TabsTrigger>
            <TabsTrigger value="categorias" className="min-h-[38px]">Categorías</TabsTrigger>
            <TabsTrigger value="fuentes" className="min-h-[38px]">Medio de Pago</TabsTrigger>
            <TabsTrigger value="presupuestos" className="min-h-[38px]">Presupuestos</TabsTrigger>
            <TabsTrigger value="tendencia" className="min-h-[38px]">Tendencia</TabsTrigger>
          </TabsList>

          <TabsContent value="resumen" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos</CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl sm:text-3xl font-bold text-green-600 break-words">
                    {formatCurrency(report.summary.income, currencyBase)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {report.summary.prevIncome > 0
                      ? `${((report.summary.income / report.summary.prevIncome - 1) * 100).toFixed(1)}% vs mes anterior`
                      : "Mes actual"}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Gastos</CardTitle>
                  <TrendingDown className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl sm:text-3xl font-bold text-red-600 break-words">
                    {formatCurrency(report.summary.expense, currencyBase)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {report.summary.prevExpense > 0
                      ? `${((report.summary.expense / report.summary.prevExpense - 1) * 100).toFixed(1)}% vs mes anterior`
                      : "Mes actual"}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Balance</CardTitle>
                  <Minus className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div
                    className={`text-2xl sm:text-3xl font-bold break-words ${
                      report.summary.balance >= 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {formatCurrency(report.summary.balance, currencyBase)}
                  </div>
                  <p className="text-xs text-muted-foreground">Ingresos - Gastos</p>
                </CardContent>
              </Card>
            </div>

            {report.netWorth && (
              <NetWorthCard
                netWorth={report.netWorth}
                currencyBase={currencyBase}
              />
            )}

            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>Evolución mensual</CardTitle>
                    {trend.length > 6 && (
                      <p className="text-xs text-muted-foreground">
                        Arrastra el deslizador para recorrer el historial
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    {TREND_SERIES.map((s) => (
                      <label key={s.key} className="flex items-center gap-2 text-sm cursor-pointer select-none">
                        <Switch checked={visibleSeries[s.key]} onCheckedChange={() => toggleSeries(s.key)} />
                        <span className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {trend.length === 0 || trend.every((t) => !t.income && !t.expense) ? (
                  <EmptyState message="Sin movimientos registrados. Registra gastos e ingresos para ver tu evolución." />
                ) : !anySeriesVisible ? (
                  <EmptyState message="Activa al menos una serie (Ingresos, Gastos o Balance) para ver el gráfico." />
                ) : (
                  <MonthlyTrendChart trend={trend} currencyBase={currencyBase} visible={visibleSeries} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tasa de ahorro mensual</CardTitle>
              </CardHeader>
              <CardContent>
                {savingsRateTrend.length === 0 || savingsRateTrend.every((s) => s.savingsRate === null) ? (
                  <EmptyState message="Registra ingresos y gastos para ver tu porcentaje de ahorro mes a mes." />
                ) : (
                  <SavingsRateChart data={savingsRateTrend} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="categorias" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Desglose por Categoría</CardTitle>
                  <Select value={type} onValueChange={(v) => setType(v as "gasto" | "ingreso")}>
                    <SelectTrigger className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gasto">Gastos</SelectItem>
                      <SelectItem value="ingreso">Ingresos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {report.categoryBreakdown.length === 0 ? (
                  <EmptyState message={`Sin ${type === "gasto" ? "gastos" : "ingresos"} en este mes.`} />
                ) : (
                  <div className="grid gap-6 md:grid-cols-2 items-start">
                    <DonutBreakdownChart data={report.categoryBreakdown} currencyBase={currencyBase} />
                    <div className="space-y-2">
                      {report.categoryBreakdown.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: getColorValue(c.color) }}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{c.name}</p>
                              <p className="text-xs text-muted-foreground">{c.count} movimientos</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-semibold font-mono tabular-nums">
                              {formatCurrency(c.total, currencyBase)}
                            </p>
                            <p className="text-xs text-muted-foreground">{c.percentage}%</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Evolución mensual por categoría ({type === "gasto" ? "gastos" : "ingresos"})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {categoryMonthlyTrend.points.length === 0 ? (
                  <EmptyState message={`Sin histórico de ${type === "gasto" ? "gastos" : "ingresos"} por categoría.`} />
                ) : (
                  <CategoryTrendChart data={categoryMonthlyTrend} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="fuentes" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Desglose por Medio de Pago (gastos)</CardTitle>
              </CardHeader>
              <CardContent>
                {report.sourceBreakdown.length === 0 ? (
                  <EmptyState message="Sin gastos en este mes." />
                ) : (
                  <div className="grid gap-6 md:grid-cols-2 items-start">
                    <DonutBreakdownChart data={report.sourceBreakdown} currencyBase={currencyBase} />
                    <div className="space-y-2">
                      {report.sourceBreakdown.map((s) => (
                        <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: getColorValue(s.color) }}
                            />
                            <p className="text-sm font-medium truncate">{s.name}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-semibold font-mono tabular-nums">
                              {formatCurrency(s.total, currencyBase)}
                            </p>
                            <p className="text-xs text-muted-foreground">{s.percentage}%</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Distribución de saldo por billetera</CardTitle>
              </CardHeader>
              <CardContent>
                {walletBalances.length === 0 ? (
                  <EmptyState message="No hay billeteras activas para mostrar." />
                ) : (
                  <WalletDistributionChart wallets={walletBalances} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="presupuestos" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Presupuesto vs. gasto real</CardTitle>
                  {budgetVsActual.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-green-100 px-2.5 py-0.5 font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
                        {budgetCounts.ok} en meta
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                        {budgetCounts.warning} en alerta
                      </span>
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                        {budgetCounts.exceeded} excedidos
                      </span>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {budgetVsActual.length === 0 ? (
                  <EmptyState
                    message="No tienes presupuestos mensuales definidos para este mes."
                    action={
                      <Link href="/dashboard/presupuestos">
                        <Button variant="outline" size="sm">Gestionar presupuestos</Button>
                      </Link>
                    }
                  />
                ) : (
                  <BudgetVsActualChart data={budgetVsActual} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tendencia" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Balance diario acumulado del mes</CardTitle>
              </CardHeader>
              <CardContent>
                {report.dailyBalance.every((d) => d.balance === 0) ? (
                  <EmptyState message="Sin movimientos en este mes para graficar." />
                ) : (
                  <DailyBalanceChart data={report.dailyBalance} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Gasto por día de la semana</CardTitle>
              </CardHeader>
              <CardContent>
                {weekdaySpending.every((d) => d.total === 0) ? (
                  <EmptyState message="Sin gastos en este mes para analizar por día de la semana." />
                ) : (
                  <WeekdaySpendingChart data={weekdaySpending} currencyBase={currencyBase} />
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
