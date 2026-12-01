# Gráficas Responsivas Multidispositivo y Nuevas Visualizaciones — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rediseñar las 4 gráficas existentes para eliminar recortes en móvil, tablet y desktop e incorporar 5 nuevas visualizaciones financieras (Presupuesto vs. real, Tasa de ahorro, Gasto por día de semana, Evolución por categoría y Distribución por billetera) de forma híbrida en `Reportes`, `Billeteras` y `Presupuestos`.

**Architecture:** Se descompone `components/report-charts.tsx` en módulos independientes dentro de `components/charts/` apoyados en primitivas responsivas basadas en `ResizeObserver`, formato compacto de moneda para ejes Y y leyendas HTML externas al SVG. En backend se añaden funciones puras en `lib/reports.ts` y se amplía el único `batchGet` de `GET /api/reportes` (`Transacciones!A:N` + `Presupuestos!A:I`) para excluir transferencias (`TransferId`) de métricas de reportes sin incrementar llamadas HTTP a Google Sheets.

**Tech Stack:** Next.js 14 (App Router), TypeScript 5, React 18, Recharts 3, Tailwind CSS, shadcn/ui, TanStack Query v5, date-fns 3, Vitest 1.6, Playwright 1.62.

**Spec:** `docs/superpowers/specs/2026-11-30-graficas-responsivas-design.md`

## Global Constraints

- Cero recortes de ejes, etiquetas, porcentajes o leyendas en viewports de celular (`360px`/`390px`), tablet (`768px`) y desktop (`1280px`).
- Cero overflow horizontal (`scrollWidth <= clientWidth`) en las 5 pestañas de `Reportes`, en `Billeteras` y en `Presupuestos`.
- Exclusión de filas con `TransferId` de ingresos, gastos, tasa de ahorro y desgloses en reportes, manteniendo esas transferencias en el cálculo de saldo por billetera (`computeWallets`).
- Un solo `batchGet` en `GET /api/reportes` y cero peticiones extra en `/dashboard/billeteras` y `/dashboard/presupuestos`.
- Mantener Recharts con `next/dynamic(..., { ssr: false })` para todas las gráficas y respetar compatibilidad hacia atrás en los campos previos de `GET /api/reportes`.
- En Windows sobre la unidad `G:`, ejecutar `npm --prefix G:\...` con letra `G:` en mayúscula para Vitest y `git -c safe.directory=*` para comandos git.

## Review Focus

- **`formatCompactCurrency` con valores no finitos o negativos grandes (`NaN`, `Infinity`, `-12_500_000`)**: debe devolver un string limpio (`$0` para no finitos y signo negativo preservado) sin lanzar ni mostrar `"NaN"` (verificado en Task 1).
- **Categoría con presupuesto mensual y `$0` gastado (o `limitAmount <= 0`)**: `buildBudgetVsActual` debe resolver nombre/color desde el mapa `categories` y devolver `percentage: 0` sin `NaN`/`Infinity` (verificado en Task 2).
- **Transferencias entre billeteras (`TransferId`) dentro del mes**: deben excluirse de ingresos, gastos, tasa de ahorro, día de la semana y presupuestos, mientras siguen contabilizándose en `walletBalances` (verificado en Task 2 y Task 3).
- **Ancho de contenedor `0` antes del primer `ResizeObserver` o al cambiar pestaña Radix `Tabs`**: los cálculos de tier y radio de `DonutBreakdownChart` deben acotar a un mínimo seguro para nunca pasar radios `<= 0` a Recharts (verificado en Task 4).
- **Billetera con saldo negativo (p. ej. tarjeta de crédito `-$450.000`) junto a billeteras positivas**: `WalletDistributionChart` debe renderizar la barra a la izquierda de `x = 0` y calcular `%` de participación únicamente sobre la suma de saldos positivos (verificado en Task 6 y Task 8).

---

## File Structure

- **Modify:** `lib/currency.ts` — agregar `formatCompactCurrency`.
- **Modify:** `lib/utils.ts` — re-exportar `formatCompactCurrency`.
- **Modify:** `lib/reports.ts` — agregar `transferId?`, `excludeTransfers`, `buildSavingsRateTrend`, `buildWeekdaySpending`, `buildCategoryMonthlyTrend`, `buildBudgetVsActual`.
- **Modify:** `app/api/reportes/route.ts` — ampliar `batchGet` (`Transacciones!A:N`, `Presupuestos!A:I`), aceptar `today`, separar `allTransactions` vs `reportTransactions`, devolver los 5 campos nuevos.
- **Modify:** `hooks/use-reports.ts` — ampliar `ReportData` y enviar `today` local.
- **Create:** `components/charts/chart-helpers.ts` — utilidades puras y testables (`getChartTier`, `getYAxisWidth`, `getWindowStartIndex`, `truncateLabel`, `computeDonutRadii`, `computeWalletShares`).
- **Create:** `components/charts/chart-primitives.tsx` — `useChartContainer`, `ChartLegend`, `ChartTooltip`, constantes de estilo/márgenes.
- **Create:** `components/charts/monthly-trend-chart.tsx` — Evolución mensual mejorada.
- **Create:** `components/charts/donut-breakdown-chart.tsx` — Dona unificada para Categorías y Medios de Pago.
- **Create:** `components/charts/daily-balance-chart.tsx` — Balance diario acumulado mejorado.
- **Create:** `components/charts/budget-vs-actual-chart.tsx` — Presupuesto vs. gasto real.
- **Create:** `components/charts/savings-rate-chart.tsx` — Tasa de ahorro mensual.
- **Create:** `components/charts/weekday-spending-chart.tsx` — Gasto por día de la semana.
- **Create:** `components/charts/category-trend-chart.tsx` — Evolución mensual por categoría (Top 5 + Otros).
- **Create:** `components/charts/wallet-distribution-chart.tsx` — Distribución de saldos por billetera (con soporte de negativos).
- **Delete:** `components/report-charts.tsx` — reemplazado por `components/charts/*`.
- **Modify:** `app/dashboard/reportes/page.tsx` — 5 pestañas, 9 gráficas lazy-loaded, export CSV actualizado.
- **Modify:** `app/dashboard/billeteras/page.tsx` — integra `WalletDistributionChart` cuando `wallets.length >= 2`.
- **Modify:** `app/dashboard/presupuestos/page.tsx` — integra `BudgetVsActualChart` cuando `budgets.length >= 1`.
- **Test (Unit):** `lib/__tests__/currency.test.ts`, `lib/__tests__/reports.test.ts`, `components/charts/__tests__/chart-helpers.test.ts`.
- **Test (E2E):** `e2e/helpers.ts`, `e2e/app.spec.ts`, `e2e/mobile.spec.ts`.

---

### Task 1: Formato compacto de moneda (`formatCompactCurrency`)

**Files:**
- Modify: `lib/currency.ts:156-172`
- Modify: `lib/utils.ts:8`
- Test: `lib/__tests__/currency.test.ts`

**Interfaces:**
- Consumes: `getCurrencyInfo(code: string)` de `lib/currency.ts`.
- Produces: `export function formatCompactCurrency(amount: number, currency: string, locale?: string): string` (exportada en `lib/currency.ts` y re-exportada en `lib/utils.ts`).

- [ ] **Step 1: Write the failing tests in `lib/__tests__/currency.test.ts`**

```ts
describe("formatCompactCurrency", () => {
  it("formatea millones y miles en COP de forma compacta", () => {
    const million = formatCompactCurrency(1_500_000, "COP");
    const thousand = formatCompactCurrency(45_000, "COP");
    expect(million).toMatch(/1[,.]5/);
    expect(million.length).toBeLessThan(12);
    expect(thousand).toMatch(/45/);
    expect(thousand.length).toBeLessThan(10);
  });

  it("preserva signo negativo en montos grandes", () => {
    const neg = formatCompactCurrency(-12_500_000, "COP");
    expect(neg).toContain("-");
    expect(neg).toMatch(/12[,.]5/);
  });

  it("maneja 0 y valores no finitos (NaN, Infinity) de forma segura", () => {
    expect(formatCompactCurrency(0, "COP")).toMatch(/0/);
    expect(formatCompactCurrency(Number.NaN, "COP")).not.toContain("NaN");
    expect(formatCompactCurrency(Number.POSITIVE_INFINITY, "USD")).not.toContain("Infinity");
  });

  it("soporta USD, EUR y monedas desconocidas sin lanzar", () => {
    expect(formatCompactCurrency(2500, "USD")).toMatch(/\$2\.5K/i);
    expect(formatCompactCurrency(1200, "EUR")).toContain("€");
    expect(formatCompactCurrency(500, "XYZ")).toContain("XYZ");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- lib/__tests__/currency.test.ts`
Expected: FAIL (`formatCompactCurrency` no exportada).

- [ ] **Step 3: Implement `formatCompactCurrency` in `lib/currency.ts` and re-export in `lib/utils.ts`**

Signature: `export function formatCompactCurrency(amount: number, currency: string, locale?: string): string`.
Normalize non-finite inputs to `0`. Use `new Intl.NumberFormat(loc, { style: "currency", currency: info.code, notation: "compact", maximumFractionDigits: 1 }).format(safe)` inside `try/catch`; in `catch`, fall back to compact suffix (`M`/`k`) prefixed with `${info.code} `. Re-export `formatCompactCurrency` alongside `formatCurrency` in `lib/utils.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- lib/__tests__/currency.test.ts`
Expected: PASS (todos los tests de `currency.test.ts` en verde).

- [ ] **Step 5: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add lib/currency.ts lib/utils.ts lib/__tests__/currency.test.ts
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(currency): agregar formatCompactCurrency para ejes compactos de gráficas"
```

---

### Task 2: Agregaciones puras de reportes y exclusión de transferencias

**Files:**
- Modify: `lib/reports.ts:1-257`
- Test: `lib/__tests__/reports.test.ts`

**Interfaces:**
- Consumes: `convertAmountToBase`, `RateRow` de `lib/currency.ts`; `round2`, `isInMonth`, `monthKey`, `shiftMonth`, `TrendPoint`, `BudgetPeriod`, `ReportTransaction` de `lib/reports.ts`.
- Produces (en `lib/reports.ts`):
  - `ReportTransaction.transferId?: string`
  - `export function excludeTransfers<T extends { transferId?: string }>(transactions: T[]): T[]`
  - `export interface SavingsRatePoint { month: string; income: number; expense: number; saved: number; savingsRate: number | null }`
  - `export function buildSavingsRateTrend(trend: TrendPoint[]): SavingsRatePoint[]`
  - `export interface WeekdaySpendingPoint { dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6; label: string; total: number; count: number; average: number }`
  - `export function buildWeekdaySpending(transactions: ReportTransaction[], month: string): WeekdaySpendingPoint[]`
  - `export interface CategoryTrendSeries { id: string; name: string; color: string }`
  - `export interface CategoryTrendPoint { month: string; [categoryId: string]: string | number }`
  - `export interface CategoryTrendData { series: CategoryTrendSeries[]; points: CategoryTrendPoint[] }`
  - `export function buildCategoryMonthlyTrend(transactions: ReportTransaction[], endMonth: string, type: "gasto" | "ingreso", topN?: number): CategoryTrendData`
  - `export interface RawBudgetRow { id: string; categoryId: string; limitAmount: number; periodKey: string; currencyBase: string; periodo: BudgetPeriod }`
  - `export interface BudgetVsActualItem { id: string; categoryId: string; categoryName: string; categoryColor: string; limit: number; spent: number; remaining: number; percentage: number; status: "ok" | "warning" | "exceeded" }`
  - `export function buildBudgetVsActual(budgets: RawBudgetRow[], transactions: ReportTransaction[], categories: Map<string, { name: string; color: string }>, month: string, currencyBase: string, rateRows: RateRow[]): BudgetVsActualItem[]`

- [ ] **Step 1: Write the failing tests in `lib/__tests__/reports.test.ts`**

```ts
describe("excludeTransfers", () => {
  it("descarta transacciones con transferId y conserva gastos/ingresos normales", () => {
    const res = excludeTransfers([
      tx({ id: "a" }),
      tx({ id: "b", transferId: "lnk1::s2::out" }),
      tx({ id: "c", type: "ingreso", transferId: "lnk1::s1::in" }),
    ]);
    expect(res.map((t) => t.id)).toEqual(["a"]);
  });
});

describe("buildSavingsRateTrend", () => {
  it("calcula tasa positiva, negativa y null cuando income === 0", () => {
    const res = buildSavingsRateTrend([
      { month: "2026-06", income: 2000, expense: 1500, balance: 500 },
      { month: "2026-07", income: 1000, expense: 1400, balance: -400 },
      { month: "2026-08", income: 0, expense: 300, balance: -300 },
    ]);
    expect(res[0]).toEqual({ month: "2026-06", income: 2000, expense: 1500, saved: 500, savingsRate: 25 });
    expect(res[1].savingsRate).toBe(-40);
    expect(res[2].savingsRate).toBeNull();
  });
});

describe("buildWeekdaySpending", () => {
  it("agrupa gastos del mes de Lunes (0) a Domingo (6) en fecha local sin desfase UTC", () => {
    // 2026-08-03 es Lunes, 2026-08-09 es Domingo, 2026-08-10 es Lunes
    const res = buildWeekdaySpending(
      [
        tx({ id: "1", type: "gasto", amountBase: 100, date: "2026-08-03" }),
        tx({ id: "2", type: "gasto", amountBase: 200, date: "2026-08-10" }),
        tx({ id: "3", type: "gasto", amountBase: 50, date: "2026-08-09" }),
        tx({ id: "4", type: "ingreso", amountBase: 999, date: "2026-08-03" }),
        tx({ id: "5", type: "gasto", amountBase: 500, date: "2026-07-06" }),
      ],
      "2026-08"
    );
    expect(res).toHaveLength(7);
    expect(res[0]).toEqual({ dayIndex: 0, label: "Lun", total: 300, count: 2, average: 150 });
    expect(res[6]).toEqual({ dayIndex: 6, label: "Dom", total: 50, count: 1, average: 50 });
    expect(res[2]).toEqual({ dayIndex: 2, label: "Mié", total: 0, count: 0, average: 0 });
  });
});

describe("buildCategoryMonthlyTrend", () => {
  it("selecciona Top 5 categorías y agrupa el resto en 'otros'", () => {
    const txs = [
      ...["c1", "c2", "c3", "c4", "c5", "c6", "c7"].map((id, i) =>
        tx({ id, categoryId: id, categoryName: `Cat ${i + 1}`, amountBase: (7 - i) * 100, date: "2026-08-05" })
      ),
      tx({ id: "prev", categoryId: "c1", categoryName: "Cat 1", amountBase: 50, date: "2026-07-05" }),
    ];
    const res = buildCategoryMonthlyTrend(txs, "2026-08", "gasto", 5);
    expect(res.series.map((s) => s.id)).toEqual(["c1", "c2", "c3", "c4", "c5", "otros"]);
    expect(res.points).toHaveLength(2);
    expect(res.points[0]).toMatchObject({ month: "2026-07", c1: 50, otros: 0 });
    expect(res.points[1]).toMatchObject({ month: "2026-08", c1: 700, otros: 300 });
  });

  it("omite 'otros' cuando hay 5 o menos categorías", () => {
    const res = buildCategoryMonthlyTrend([tx({ categoryId: "c1", date: "2026-08-01" })], "2026-08", "gasto", 5);
    expect(res.series.map((s) => s.id)).toEqual(["c1"]);
  });
});

describe("buildBudgetVsActual", () => {
  it("resuelve categorías con $0 gastado, convierte moneda, clasifica estados y ordena por % desc", () => {
    const categories = new Map([
      ["c1", { name: "Mercado", color: "emerald-500" }],
      ["c2", { name: "Ocio", color: "purple-500" }],
      ["c3", { name: "Salud", color: "red-500" }],
    ]);
    const budgets: RawBudgetRow[] = [
      { id: "b1", categoryId: "c1", limitAmount: 1000, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b2", categoryId: "c2", limitAmount: 500, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b3", categoryId: "c3", limitAmount: 300, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" },
      { id: "b-other", categoryId: "c1", limitAmount: 200, periodKey: "2026-08-10", currencyBase: "COP", periodo: "semana" },
    ];
    const txs = [
      tx({ categoryId: "c1", amountBase: 850, date: "2026-08-10" }),
      tx({ categoryId: "c2", amountBase: 600, date: "2026-08-12" }),
      tx({ categoryId: "c1", amountBase: 500, date: "2026-08-12", transferId: "lnk::s2::out" }),
    ];
    const res = buildBudgetVsActual(budgets, excludeTransfers(txs), categories, "2026-08", "COP", []);
    expect(res.map((r) => [r.id, r.status, r.percentage, r.spent])).toEqual([
      ["b2", "exceeded", 120, 600],
      ["b1", "warning", 85, 850],
      ["b3", "ok", 0, 0],
    ]);
  });

  it("maneja limitAmount === 0 sin NaN ni Infinity", () => {
    const categories = new Map([["c1", { name: "Mercado", color: "emerald-500" }]]);
    const res = buildBudgetVsActual(
      [{ id: "b0", categoryId: "c1", limitAmount: 0, periodKey: "2026-08", currencyBase: "COP", periodo: "mes" }],
      [tx({ categoryId: "c1", amountBase: 100, date: "2026-08-05" })],
      categories,
      "2026-08",
      "COP",
      []
    );
    expect(Number.isFinite(res[0].percentage)).toBe(true);
    expect(res[0].percentage).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- lib/__tests__/reports.test.ts`
Expected: FAIL (funciones no exportadas).

- [ ] **Step 3: Implement the functions in `lib/reports.ts`**

Add `transferId?: string` to `ReportTransaction` and implement `excludeTransfers`, `buildSavingsRateTrend`, `buildWeekdaySpending`, `buildCategoryMonthlyTrend`, and `buildBudgetVsActual` matching the exact signatures and rules from the spec (section 2.2). Import `convertAmountToBase` and `type RateRow` from `./currency`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- lib/__tests__/reports.test.ts`
Expected: PASS (todos los tests de `reports.test.ts` en verde).

- [ ] **Step 5: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add lib/reports.ts lib/__tests__/reports.test.ts
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(reports): agregar agregaciones de ahorro, día de semana, tendencia por categoría, presupuesto vs real y exclusión de transferencias"
```

---

### Task 3: Endpoint `GET /api/reportes` y hook `useReport`

**Files:**
- Modify: `app/api/reportes/route.ts:1-130`
- Modify: `hooks/use-reports.ts:1-43`

**Interfaces:**
- Consumes: `excludeTransfers`, `buildSavingsRateTrend`, `buildWeekdaySpending`, `buildCategoryMonthlyTrend`, `buildBudgetVsActual`, `RawBudgetRow`, `SavingsRatePoint`, `WeekdaySpendingPoint`, `CategoryTrendData`, `BudgetVsActualItem` de `lib/reports.ts`; `computeWallets`, `WalletSource`, `WalletTransaction` de `lib/wallets.ts`; `ensureTransaccionesTransferId` de `lib/sheets-migration.ts`.
- Produces:
  - `export interface WalletBalanceItem { id: string; name: string; type: string; icon: string; color: string; balance: number }` (en `hooks/use-reports.ts`)
  - `ReportData` extendido con `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual`, `walletBalances`.

- [ ] **Step 1: Update `app/api/reportes/route.ts`**

1. Llamar `await ensureTransaccionesTransferId(sheets)`.
2. Aceptar query param opcional `today` (`/^\d{4}-\d{2}-\d{2}$/`; fallback fecha local del servidor).
3. En el único `sheets.batchGet([...])`, cambiar `"Transacciones!A:M"` → `"Transacciones!A:N"` y agregar `"Presupuestos!A:I"`.
4. Parsear `sources` (incluyendo `type`, `icon`, `initialBalance`, `active`) y `budgets` (`RawBudgetRow[]` desde `Presupuestos!A:I`).
5. Construir `allTransactions` (incluyendo `transferId: row[13] || undefined`) → calcular `walletBalances` usando `computeWallets(...)` (solo `{ id, name, type, icon, color, balance }`).
6. Filtrar `reportTransactions = excludeTransfers(allTransactions)` → calcular `summary`, `trend`, `categoryBreakdown`, `sourceBreakdown`, `dailyBalance`, `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual`.
7. Devolver todos los campos en `NextResponse.json(...)`.

- [ ] **Step 2: Update `hooks/use-reports.ts`**

Extender `ReportData` con `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual` y `walletBalances` (`WalletBalanceItem[]`). Enviar `today` (`localToday()`) en los query params de `/api/reportes`.

- [ ] **Step 3: Run typecheck and unit tests**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test`
Expected: PASS (0 errores TS y todos los tests unitarios en verde).

- [ ] **Step 4: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add app/api/reportes/route.ts hooks/use-reports.ts
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(api/reportes): incluir nuevas métricas y excluir transferencias en un único batchGet"
```

---

### Task 4: Primitivas y utilidades responsivas de gráficas (`components/charts/`)

**Files:**
- Create: `components/charts/chart-helpers.ts`
- Create: `components/charts/chart-primitives.tsx`
- Test: `components/charts/__tests__/chart-helpers.test.ts`

**Interfaces:**
- Consumes: `formatCompactCurrency` de `lib/currency.ts`.
- Produces (en `components/charts/chart-helpers.ts`):
  - `export type ChartTier = "compact" | "medium" | "wide"`
  - `export function getChartTier(width: number): ChartTier` (`< 420` compact, `< 720` medium, else wide; `width <= 0` → `"compact"`)
  - `export function getYAxisWidth(tier: ChartTier): number` (`56` compact, `72` medium/wide)
  - `export function getWindowStartIndex(length: number, tier: ChartTier): number` (ventana de 6 en compact, 12 en medium/wide)
  - `export function truncateLabel(text: string, maxChars: number): string`
  - `export function computeDonutRadii(width: number, height: number): { innerRadius: number; outerRadius: number }` (acotado con mínimo seguro `outerRadius >= 48`, `innerRadius >= 30`, nunca `<= 0` incluso si `width === 0`)
  - `export function computeWalletShares(wallets: Array<{ id: string; balance: number }>): Record<string, number | null>` (`%` solo sobre la suma de saldos positivos; `null` si `balance <= 0` o total positivo `<= 0`)
- Produces (en `components/charts/chart-primitives.tsx`):
  - `export function useChartContainer(): { ref: React.RefObject<HTMLDivElement>; width: number; tier: ChartTier }`
  - `export interface LegendItem { id: string; label: string; color: string; detail?: string }`
  - `export function ChartLegend(props: { items: LegendItem[]; hiddenIds?: Set<string>; onToggle?: (id: string) => void }): JSX.Element`
  - `export function ChartTooltipFrame(props: { title?: string; rows: Array<{ label: string; value: string; color?: string }>; footer?: string }): JSX.Element`
  - `export const CHART_MARGIN = { top: 8, right: 12, left: 0, bottom: 4 }`

- [ ] **Step 1: Write the failing tests in `components/charts/__tests__/chart-helpers.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import {
  computeDonutRadii,
  computeWalletShares,
  getChartTier,
  getWindowStartIndex,
  getYAxisWidth,
  truncateLabel,
} from "../chart-helpers";

describe("getChartTier y dimensiones", () => {
  it("clasifica compact (<420), medium (420..719) y wide (>=720)", () => {
    expect(getChartTier(0)).toBe("compact");
    expect(getChartTier(360)).toBe("compact");
    expect(getChartTier(420)).toBe("medium");
    expect(getChartTier(719)).toBe("medium");
    expect(getChartTier(720)).toBe("wide");
  });

  it("asigna ancho de eje Y y ventana de meses según tier", () => {
    expect(getYAxisWidth("compact")).toBe(56);
    expect(getYAxisWidth("wide")).toBe(72);
    expect(getWindowStartIndex(18, "compact")).toBe(12);
    expect(getWindowStartIndex(18, "wide")).toBe(6);
    expect(getWindowStartIndex(4, "compact")).toBe(0);
  });
});

describe("truncateLabel", () => {
  it("trunca textos largos con elipsis y conserva cortos", () => {
    expect(truncateLabel("Alimentación diaria", 10)).toBe("Alimentac…");
    expect(truncateLabel("Ocio", 10)).toBe("Ocio");
  });
});

describe("computeDonutRadii", () => {
  it("nunca devuelve radios <= 0 aunque el contenedor mida 0", () => {
    const zero = computeDonutRadii(0, 240);
    expect(zero.outerRadius).toBeGreaterThanOrEqual(48);
    expect(zero.innerRadius).toBeGreaterThanOrEqual(30);
    expect(zero.innerRadius).toBeLessThan(zero.outerRadius);

    const mobile = computeDonutRadii(320, 240);
    expect(mobile.outerRadius).toBeLessThanOrEqual(80);
  });
});

describe("computeWalletShares", () => {
  it("calcula % solo sobre saldos positivos y devuelve null en saldos negativos", () => {
    const shares = computeWalletShares([
      { id: "a", balance: 600 },
      { id: "b", balance: 400 },
      { id: "tc", balance: -450 },
    ]);
    expect(shares).toEqual({ a: 60, b: 40, tc: null });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- components/charts/__tests__/chart-helpers.test.ts`
Expected: FAIL (módulo no encontrado).

- [ ] **Step 3: Implement `chart-helpers.ts` and `chart-primitives.tsx`**

Implement all pure helpers in `components/charts/chart-helpers.ts`. In `components/charts/chart-primitives.tsx`, implement `useChartContainer` using `ResizeObserver` (observing `ref.current`, guarding `typeof ResizeObserver !== "undefined"`, cleaning up on unmount), `ChartLegend` (HTML `flex flex-wrap`, button when `onToggle` is passed with `aria-pressed` and dimmed style when hidden), and `ChartTooltipFrame` (Tailwind popover tokens).

- [ ] **Step 4: Run test and typecheck**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test -- components/charts/__tests__/chart-helpers.test.ts`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add components/charts/chart-helpers.ts components/charts/chart-primitives.tsx components/charts/__tests__/chart-helpers.test.ts
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(charts): agregar primitivas responsivas basadas en ResizeObserver y helpers compartidos"
```

---

### Task 5: Rediseñar las 4 gráficas existentes en `components/charts/`

**Files:**
- Create: `components/charts/monthly-trend-chart.tsx`
- Create: `components/charts/donut-breakdown-chart.tsx`
- Create: `components/charts/daily-balance-chart.tsx`

**Interfaces:**
- Consumes: `useChartContainer`, `ChartLegend`, `ChartTooltipFrame`, `CHART_MARGIN` de `./chart-primitives`; `getYAxisWidth`, `getWindowStartIndex`, `computeDonutRadii` de `./chart-helpers`; `formatCurrency`, `formatCompactCurrency` de `@/lib/currency`; `getColorValue` de `@/lib/color-map`; `TrendPoint`, `BreakdownItem`, `DailyPoint` de `@/lib/reports`.
- Produces:
  - `export function MonthlyTrendChart(props: { trend: TrendPoint[]; currencyBase: string; visible: { income: boolean; expense: boolean; balance: boolean } }): JSX.Element`
  - `export function DonutBreakdownChart(props: { data: BreakdownItem[]; currencyBase: string }): JSX.Element`
  - `export function DailyBalanceChart(props: { data: DailyPoint[]; currencyBase: string }): JSX.Element`

- [ ] **Step 1: Create `components/charts/monthly-trend-chart.tsx`**

Usar `useChartContainer()`, `YAxis width={getYAxisWidth(tier)}` con `formatCompactCurrency`, `XAxis minTickGap={tier === "compact" ? 28 : 20}`, `<ReferenceLine y={0} />` si `visible.balance` y existe algún balance negativo, `<Brush height={32} travellerWidth={16} startIndex={getWindowStartIndex(trend.length, tier)} />` cuando `trend.length > (tier === "compact" ? 6 : 12)`, tooltip con `allowEscapeViewBox={{ x: false, y: false }}` y `ChartTooltipFrame`, y `ChartLegend` HTML externa con las series activas.

- [ ] **Step 2: Create `components/charts/donut-breakdown-chart.tsx`**

Usar `useChartContainer()`, altura `tier === "compact" ? 240 : 290`, radios `computeDonutRadii(width, height)`, etiqueta central `<text>` con el total (`formatCompactCurrency` en compact, `formatCurrency` en medium/wide), etiquetas externas de `%` **solo cuando `(percent ?? 0) >= 0.06`** con `labelLine` corto, `Tooltip` exacto y `ChartLegend` HTML debajo mostrando todos los ítems (`name` + `${percentage}%`).

- [ ] **Step 3: Create `components/charts/daily-balance-chart.tsx`**

Usar `useChartContainer()`, `YAxis width={getYAxisWidth(tier)}` con `formatCompactCurrency` (corrige el corte izquierdo), `XAxis minTickGap={tier === "compact" ? 28 : 16}`, `<ReferenceLine y={0} strokeDasharray="3 3" />`, gradiente azul limpio y `Tooltip` con `ChartTooltipFrame` (fecha `dd MMM yyyy` + monto exacto).

- [ ] **Step 4: Run typecheck and lint**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run lint`
Expected: PASS (0 errores).

- [ ] **Step 5: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add components/charts/monthly-trend-chart.tsx components/charts/donut-breakdown-chart.tsx components/charts/daily-balance-chart.tsx
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(charts): rediseñar MonthlyTrend, DonutBreakdown y DailyBalance para múltiples dispositivos"
```

---

### Task 6: Implementar las 5 nuevas gráficas en `components/charts/`

**Files:**
- Create: `components/charts/budget-vs-actual-chart.tsx`
- Create: `components/charts/savings-rate-chart.tsx`
- Create: `components/charts/weekday-spending-chart.tsx`
- Create: `components/charts/category-trend-chart.tsx`
- Create: `components/charts/wallet-distribution-chart.tsx`

**Interfaces:**
- Consumes: primitivas de `./chart-primitives`, helpers de `./chart-helpers`, `formatCurrency`/`formatCompactCurrency` de `@/lib/currency`, `getColorValue` de `@/lib/color-map`, tipos de `@/lib/reports` y `WalletBalanceItem` de `@/hooks/use-reports`.
- Produces:
  - `export function BudgetVsActualChart(props: { data: BudgetVsActualItem[]; currencyBase: string }): JSX.Element`
  - `export function SavingsRateChart(props: { data: SavingsRatePoint[]; currencyBase: string }): JSX.Element`
  - `export function WeekdaySpendingChart(props: { data: WeekdaySpendingPoint[]; currencyBase: string }): JSX.Element`
  - `export function CategoryTrendChart(props: { data: CategoryTrendData; currencyBase: string }): JSX.Element`
  - `export function WalletDistributionChart(props: { wallets: WalletBalanceItem[]; currencyBase: string }): JSX.Element`

- [ ] **Step 1: Create `components/charts/budget-vs-actual-chart.tsx`**

`BarChart layout="vertical"` con altura `Math.max(200, data.length * 56 + 44)`, `YAxis type="category" dataKey="categoryName"` truncado (`truncateLabel`, `width={tier === "compact" ? 88 : 130}`), `XAxis type="number"` con `formatCompactCurrency`, 2 barras (`limit` neutro y `spent` con `<Cell>` verde `#22c55e` / ámbar `#f59e0b` / rojo `#ef4444` según `status`), `ChartTooltipFrame` con Límite, Gastado, Restante/Excedido y `%`, y `ChartLegend` externa.

- [ ] **Step 2: Create `components/charts/savings-rate-chart.tsx`**

`AreaChart` sobre `dataKey="savingsRate"` con `connectNulls={false}`, `YAxis width={48}` formateado `${v}%`, `<ReferenceLine y={0} />`, ventana adaptativa 6/12 meses con `<Brush>` táctil si excede la ventana, y `ChartTooltipFrame` mostrando `% ahorrado`, monto ahorrado (`saved`), ingresos y gastos (o `"Sin ingresos registrados"` cuando `savingsRate === null`).

- [ ] **Step 3: Create `components/charts/weekday-spending-chart.tsx`**

`BarChart` de `Lun`–`Dom` (`dataKey="total"`), altura `tier === "compact" ? 260 : 300`, resaltando la barra con `total === maxTotal && maxTotal > 0` en `#ef4444` y el resto en `#fca5a5`, `YAxis` compacto y `ChartTooltipFrame` con total, cantidad de movimientos y promedio.

- [ ] **Step 4: Create `components/charts/category-trend-chart.tsx`**

`BarChart` apilado (`stackId="cat"`) con `useState<Set<string>>` para series ocultas en `ChartLegend` (toggle interactivo), colores vía `getColorValue(s.color)`, ventana adaptativa 6/12 meses con `<Brush>`, `YAxis` compacto y `ChartTooltipFrame` ordenado descendentemente con total del mes.

- [ ] **Step 5: Create `components/charts/wallet-distribution-chart.tsx`**

`BarChart layout="vertical"` con altura `Math.max(180, wallets.length * 48 + 44)`, `YAxis` truncado (`width={tier === "compact" ? 88 : 130}`), `XAxis` compacto, `<ReferenceLine x={0} />`, `<Cell>` con `getColorValue(w.color)` por billetera, y `ChartTooltipFrame` usando `computeWalletShares(wallets)` para mostrar saldo exacto, tipo y `%` (solo si `balance > 0`).

- [ ] **Step 6: Run typecheck and lint**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run lint`
Expected: PASS (0 errores).

- [ ] **Step 7: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add components/charts/budget-vs-actual-chart.tsx components/charts/savings-rate-chart.tsx components/charts/weekday-spending-chart.tsx components/charts/category-trend-chart.tsx components/charts/wallet-distribution-chart.tsx
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(charts): implementar las 5 nuevas gráficas responsivas"
```

---

### Task 7: Integración en `Reportes`, `Billeteras` y `Presupuestos` + eliminar `report-charts.tsx`

**Files:**
- Modify: `app/dashboard/reportes/page.tsx:1-352`
- Modify: `app/dashboard/billeteras/page.tsx:1-500`
- Modify: `app/dashboard/presupuestos/page.tsx:1-330`
- Delete: `components/report-charts.tsx`

**Interfaces:**
- Consumes: las 8 exportaciones de `components/charts/*` vía `next/dynamic(..., { ssr: false })`; `ReportData` de `hooks/use-reports.ts`; `useBilleteras` de `hooks/use-billeteras.ts`; `useBudgets` de `hooks/use-budgets.ts`.
- Produces: UI completa de las 5 pestañas de `/dashboard/reportes`, tarjeta gráfica en `/dashboard/billeteras` y tarjeta gráfica en `/dashboard/presupuestos`.

- [ ] **Step 1: Update `app/dashboard/reportes/page.tsx`**

1. Reemplazar los imports dinámicos de `@/components/report-charts` por imports directos con `next/dynamic(..., { ssr: false })` desde `@/components/charts/*` (con placeholders de altura apropiada).
2. Configurar las 5 pestañas en `TabsList`: `Resumen`, `Categorías`, `Medio de Pago`, `Presupuestos`, `Tendencia` (asegurando touch targets `min-h-[44px]` y envolvente/desplazable sin overflow horizontal).
3. Ubicar las gráficas según la tabla de la sección 4.1 del spec:
   - `Resumen`: cards + `MonthlyTrendChart` + tarjeta `"Tasa de ahorro mensual"` (`SavingsRateChart`).
   - `Categorías`: selector `Gastos/Ingresos` + `DonutBreakdownChart` + lista + tarjeta `"Evolución mensual por categoría"` (`CategoryTrendChart`).
   - `Medio de Pago`: `DonutBreakdownChart` + lista + tarjeta `"Distribución de saldo por billetera"` (`WalletDistributionChart`).
   - `Presupuestos`: resumen de conteos (en meta / en alerta / excedidos) + `BudgetVsActualChart` + empty state con `<Link href="/dashboard/presupuestos">`.
   - `Tendencia`: `DailyBalanceChart` + tarjeta `"Gasto por día de la semana"` (`WeekdaySpendingChart`).
4. Actualizar `handleExport` para soportar las 5 pestañas (incluyendo `presupuestos-YYYY-MM.csv` y columna `Tasa ahorro %` en `resumen-YYYY-MM.csv`).

- [ ] **Step 2: Integrate `WalletDistributionChart` in `app/dashboard/billeteras/page.tsx`**

Importar `WalletDistributionChart` con `next/dynamic(..., { ssr: false })`. Debajo del banner `"Saldo total"` y antes del grid de tarjetas, renderizar una tarjeta `"Distribución por billetera"` cuando `!isLoading && wallets.length >= 2`, pasando `{ id, name, type, icon, color, balance }` de `wallets`.

- [ ] **Step 3: Integrate `BudgetVsActualChart` in `app/dashboard/presupuestos/page.tsx`**

Importar `BudgetVsActualChart` con `next/dynamic(..., { ssr: false })`. Cuando `!isLoading && !isError && (budgets?.length ?? 0) >= 1`, renderizar una tarjeta `"Límite vs. gastado"` sobre el grid de presupuestos mapeando `budgets` a `BudgetVsActualItem[]` (reutilizando `round2` y umbrales `80`/`100`).

- [ ] **Step 4: Delete `components/report-charts.tsx`**

Eliminar el archivo obsoleto `components/report-charts.tsx` y verificar con búsqueda que nada en el repo lo importa.

- [ ] **Step 5: Run typecheck, lint and unit tests**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run lint`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test`
Expected: PASS (0 errores TS/ESLint y todas las suites Vitest en verde).

- [ ] **Step 6: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add app/dashboard/reportes/page.tsx app/dashboard/billeteras/page.tsx app/dashboard/presupuestos/page.tsx components/report-charts.tsx
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "feat(ui): integrar las 9 gráficas responsivas en Reportes, Billeteras y Presupuestos"
```

---

### Task 8: Pruebas E2E multidispositivo (móvil, tablet y desktop) y verificación final

**Files:**
- Modify: `e2e/helpers.ts:43-60,121-149`
- Modify: `e2e/app.spec.ts:124-136`
- Modify: `e2e/mobile.spec.ts:64-73,115-140`

**Interfaces:**
- Consumes: rutas `/dashboard/reportes`, `/dashboard/billeteras`, `/dashboard/presupuestos` y sus contratos mock en `e2e/helpers.ts`.
- Produces: helper `expectChartsWithoutClipping(page)` en `e2e/helpers.ts` y pruebas E2E cubriendo móvil (`390×844`), tablet (`768×1024`) y desktop (`1280×800`).

- [ ] **Step 1: Update `e2e/helpers.ts`**

1. Completar `REPORTE` con `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual` (incluyendo un presupuesto `ok`, uno `warning` y uno `exceeded`) y `walletBalances` (incluyendo una billetera con saldo positivo y una tarjeta con saldo negativo `-450000`).
2. Mantener `/api/presupuestos` devolviendo `{ budgets: [] }` por defecto para no romper el test existente de estado vacío en `e2e/app.spec.ts`.
3. Exportar `expectChartsWithoutClipping(page: Page)`: espera a que haya al menos un `<svg>` con `width > 100`, verifica que cada `<text>` visible dentro de esos SVG caiga dentro del `boundingClientRect` de su SVG contenedor (tolerancia `2px` por subpixel rendering) y que `document.documentElement.scrollWidth <= document.documentElement.clientWidth`.

- [ ] **Step 2: Extend `e2e/app.spec.ts` (desktop) and `e2e/mobile.spec.ts` (móvil + tablet)**

1. En `e2e/app.spec.ts`: ampliar el test de reportes para recorrer las **5 pestañas** (`Resumen`, `Categorías`, `Medio de Pago`, `Presupuestos`, `Tendencia`), comprobar los títulos de las 9 gráficas y llamar `expectChartsWithoutClipping(page)` en cada pestaña; añadir test de gráfica contextual en `/dashboard/presupuestos` sobreescribiendo `/api/presupuestos` con `page.route` y verificar `WalletDistributionChart` en `/dashboard/billeteras`.
2. En `e2e/mobile.spec.ts`:
   - En móvil (`390×844`): verificar `expectChartsWithoutClipping(page)` en las 5 pestañas de `/dashboard/reportes` y en `/dashboard/billeteras`.
   - Agregar un bloque `test.describe("tablet (768x1024)")` usando `page.setViewportSize({ width: 768, height: 1024 })` que recorra las 5 pestañas de `/dashboard/reportes` y `/dashboard/billeteras` verificando cero overflow horizontal y cero textos recortados en SVG.

- [ ] **Step 3: Run full verification suite (typecheck, lint, unit tests, E2E)**

Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run typecheck`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run lint`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test`
Run: `npm --prefix G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad run test:e2e`
Expected: PASS (0 errores, todos los tests unitarios y E2E en verde en móvil, tablet y desktop).

- [ ] **Step 4: Commit**

```bash
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad add e2e/helpers.ts e2e/app.spec.ts e2e/mobile.spec.ts
git -c safe.directory=* -C G:\Cosas_from_fedora\APPs\app_contabilidad_Dany\app-contabilidad commit -m "test(e2e): validar gráficas sin recortes en móvil, tablet y desktop"
```
