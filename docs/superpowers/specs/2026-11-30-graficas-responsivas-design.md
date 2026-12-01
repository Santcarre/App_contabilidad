# Especificación de Diseño: Gráficas Responsivas Multidispositivo y Nuevas Visualizaciones

**Fecha:** 2026-11-30
**Estado:** Aprobado en conversación — pendiente de revisión final del spec
**Alcance:** `app-contabilidad` (`lib/`, `app/api/reportes/`, `hooks/`, `components/charts/`, `app/dashboard/{reportes,billeteras,presupuestos}/`, tests unitarios y E2E)

---

## 1. Objetivo y Contexto

Mejorar las **4 gráficas existentes** en `/dashboard/reportes` para eliminar recortes de ejes, etiquetas y leyendas en celular, tablet y desktop, e incorporar **5 nuevas visualizaciones** financieras usando los datos que la aplicación ya almacena en Google Sheets (transacciones, presupuestos y saldos de billeteras).

### Criterios de éxito
- Cero recortes de ejes, etiquetas, porcentajes o leyendas en viewports de celular (`360px` / `390px`), tablet (`768px`) y desktop (`1280px`).
- Cero desbordamiento horizontal (`scrollWidth <= clientWidth`) en las 5 pestañas de `Reportes`, en `Billeteras` y en `Presupuestos`.
- Exclusión consistente de transferencias entre billeteras (`TransferId`) en ingresos, gastos, ahorro y desgloses de reportes, manteniéndolas en el cálculo del saldo real por billetera.
- Cero llamadas HTTP adicionales a Google Sheets al cargar `Reportes`, `Billeteras` o `Presupuestos`.
- Cobertura con pruebas unitarias (`vitest`) y E2E multidispositivo (`playwright`).

### Decisiones acordadas
- **Arquitectura modular**: reemplazar el archivo único `components/report-charts.tsx` por componentes enfocados en `components/charts/` que comparten primitivas responsivas basadas en `ResizeObserver`.
- **Ubicación híbrida**: todas las 9 gráficas centralizadas en `/dashboard/reportes` (5 pestañas) + integración contextual de `WalletDistributionChart` en `/dashboard/billeteras` y `BudgetVsActualChart` en `/dashboard/presupuestos`.
- **Adaptación en móvil**: adaptativo automático (ejes compactos, leyenda HTML externa al SVG, ventanas de 6/12 meses, etiquetas de porcentaje solo en porciones ≥ 6%, tooltips táctiles exactos).
- **Librería**: se mantiene Recharts con lazy-loading vía `next/dynamic` (`ssr: false`).

---

## 2. Arquitectura de Datos y Backend

### 2.1 Formato compacto de moneda (`lib/currency.ts`)
Agregar `formatCompactCurrency(amount: number, currency: string, locale?: string): string`:
- Usa `Intl.NumberFormat(loc, { style: "currency", currency: info.code, notation: "compact", maximumFractionDigits: 1 })` para ejes Y cortos (`$1,2M`, `$500k`, `-$200k`, `$0`).
- Preserva signo negativo y moneda base del usuario; incluye fallback seguro en caso de códigos no estándar.
- Los tooltips, tarjetas resumen y exportaciones CSV mantienen el formato exacto de `formatCurrency()`.

### 2.2 Nuevas funciones puras de agregación (`lib/reports.ts`)

Ampliar `ReportTransaction` con `transferId?: string` (opcional) y agregar un filtro helper `excludeTransfers(transactions: ReportTransaction[]): ReportTransaction[]` que descarta toda transacción donde `Boolean(tx.transferId)`.

Nuevos tipos y funciones puras:

1. **`SavingsRatePoint` y `buildSavingsRateTrend(trend: TrendPoint[]): SavingsRatePoint[]`**
   ```ts
   export interface SavingsRatePoint {
     month: string;
     income: number;
     expense: number;
     saved: number;
     savingsRate: number | null; // null cuando income <= 0
   }
   ```
   - `saved = round2(income - expense)`.
   - `savingsRate = income > 0 ? round2(((income - expense) / income) * 100) : null`.

2. **`WeekdaySpendingPoint` y `buildWeekdaySpending(transactions: ReportTransaction[], month: string): WeekdaySpendingPoint[]`**
   ```ts
   export interface WeekdaySpendingPoint {
     dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Lun .. 6 = Dom
     label: string;                       // "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"
     total: number;
     count: number;
     average: number;                     // count > 0 ? round2(total / count) : 0
   }
   ```
   - Filtra transacciones `type === "gasto"` dentro de `month`.
   - Calcula el día de semana usando fecha local (`new Date(y, m - 1, d)` con `(getDay() + 6) % 7`) para evitar desfases UTC.
   - Siempre devuelve los 7 días ordenados `Lun` → `Dom` (días sin gastos con `total: 0, count: 0, average: 0`).

3. **`CategoryTrendData` y `buildCategoryMonthlyTrend(transactions: ReportTransaction[], endMonth: string, type: "gasto" | "ingreso", topN = 5): CategoryTrendData`**
   ```ts
   export interface CategoryTrendSeries {
     id: string;
     name: string;
     color: string;
   }
   export interface CategoryTrendPoint {
     month: string;
     [categoryId: string]: string | number;
   }
   export interface CategoryTrendData {
     series: CategoryTrendSeries[];
     points: CategoryTrendPoint[];
   }
   ```
   - Toma todas las transacciones del `type` elegido hasta `endMonth` (mismo rango histórico que `buildFullTrend`, con tope de 600 meses).
   - Calcula el total acumulado por `categoryId`, selecciona las `topN` (default `5`) categorías de mayor volumen y agrupa las restantes en `{ id: "otros", name: "Otros", color: "slate-500" }` solo si existen categorías fuera del top.
   - Para cada mes del rango rellena `0` en las series sin movimiento para que el apilamiento sea consistente.

4. **`BudgetVsActualItem` y `buildBudgetVsActual(budgets, transactions, categories, month, currencyBase, rateRows): BudgetVsActualItem[]`**
   ```ts
   export interface RawBudgetRow {
     id: string;
     categoryId: string;
     limitAmount: number;
     periodKey: string;
     currencyBase: string;
     periodo: BudgetPeriod;
   }
   export interface BudgetVsActualItem {
     id: string;
     categoryId: string;
     categoryName: string;
     categoryColor: string;
     limit: number;
     spent: number;
     remaining: number; // round2(limit - spent); negativo si se excedió
     percentage: number; // limit > 0 ? round2((spent / limit) * 100) : 0
     status: "ok" | "warning" | "exceeded";
   }
   ```
   - Filtra presupuestos con `periodo === "mes"` y `periodKey === month`.
   - Resuelve `categoryName` y `categoryColor` desde el mapa `categories` (con fallback `"Desconocida"` / `"gray-500"`), de modo que categorías con presupuesto y \$0 gastado aparezcan correctamente.
   - Convierte `limitAmount` desde `b.currencyBase` a `currencyBase` usando fecha `${month}-01` y `rateRows`.
   - Suma gastos (`type === "gasto"`) del mes por `categoryId` sobre `transactions` ya excluidas de transferencias.
   - Clasifica `status`: `percentage >= 100` → `"exceeded"`, `percentage >= 80` → `"warning"`, resto → `"ok"`.
   - Ordena descendentemente por `percentage` (los presupuestos más críticos primero).

### 2.3 Endpoint `GET /api/reportes` (`app/api/reportes/route.ts`)
- Mantiene **una sola llamada `batchGet`** ampliando rangos:
  - `Transacciones!A:N` (antes `A:M`) + `ensureTransaccionesTransferId(sheets)`.
  - `Categorias!A:H`
  - `Fuentes!A:H`
  - `Configuracion!A:C`
  - `TasasCambio!A:F`
  - `Presupuestos!A:I` (nuevo)
- Acepta query param opcional `today=YYYY-MM-DD` (enviado por el cliente en hora local; fallback `serverToday()`).
- Construye:
  - `allTransactions` (incluye transferencias) → `computeWallets(sources, walletTransactions, currencyBase, rateRows, today)` → `walletBalances` (`{ id, name, type, icon, color, balance }[]`).
  - `reportTransactions = excludeTransfers(allTransactions)` → alimenta `summary`, `trend`, `categoryBreakdown`, `sourceBreakdown`, `dailyBalance`, `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual`.
- Mantiene compatibilidad total con los campos previos en la respuesta JSON y actualiza `ReportData` en `hooks/use-reports.ts` (enviando `today` local).

---

## 3. Primitivas Responsivas y Catálogo de Gráficas (`components/charts/`)

### 3.1 Primitivas compartidas (`components/charts/chart-primitives.tsx`)
- **`useChartContainer<T extends HTMLElement>()`**: usa `ResizeObserver` (con fallback seguro si el entorno no lo soporta) y retorna `{ ref, width, tier }` donde:
  - `compact`: `width < 420` (celulares verticales, tarjetas estrechas)
  - `medium`: `420 <= width < 720` (tablets, columnas medianas)
  - `wide`: `width >= 720` (desktop ancho)
- **`ChartLegend`**: componente HTML `flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs` renderizado fuera del `<svg>`. Soporta ítems opcionalmente interactivos (`onToggle(id)`, `hiddenIds`) para `CategoryTrendChart`.
- **`ChartTooltip`**: contenedor estilizado con tokens Tailwind (`rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md`) compatible con dark/light mode.
- **Convenciones cartesianas compartidas**:
  - `yAxisWidth`: `56` en `compact`, `72` en `medium`/`wide` (con `formatCompactCurrency`).
  - `tickFontSize`: `11` en `compact`, `12` en `medium`/`wide`.
  - `chartMargin`: `{ top: 8, right: 12, left: 0, bottom: 4 }`.
  - `Tooltip` siempre con `allowEscapeViewBox={{ x: false, y: false }}` y valores exactos (`formatCurrency`).

### 3.2 Las 4 gráficas existentes mejoradas

1. **`MonthlyTrendChart`** (`components/charts/monthly-trend-chart.tsx`)
   - Eje Y compacto (`formatCompactCurrency`) con ancho `56/72px`.
   - `XAxis` con `minTickGap={tier === "compact" ? 28 : 20}` y formato `"MMM yy"`.
   - Ventana inicial adaptativa cuando hay más historial: últimos **6 meses** en `compact`, **12 meses** en `medium`/`wide`, con `<Brush height={32} travellerWidth={16} />` táctil.
   - `<ReferenceLine y={0} />` visible cuando `visible.balance` está activo y algún punto es negativo.
   - Leyenda HTML externa (`ChartLegend`).

2. **`DonutBreakdownChart`** (`components/charts/donut-breakdown-chart.tsx`)
   - Unifica las anteriores `CategoryPieChart` y `SourcePieChart` (elimina duplicación).
   - Altura adaptativa: `240px` en `compact`, `290px` en `medium`/`wide`.
   - Radios calculados dinámicamente a partir del ancho/alto real del contenedor (`maxRadius = Math.min(width, height) / 2 - padding`), asegurando que la dona y las etiquetas nunca toquen los bordes del SVG.
   - Muestra el **total formateado** en el centro de la dona (`formatCompactCurrency` en `compact`, `formatCurrency` si cabe).
   - Etiquetas externas de porcentaje solo cuando `percent >= 0.06` (≥ 6%), evitando solapamientos y recortes; todos los elementos (incluidos los < 6%) aparecen en `ChartLegend` HTML debajo con color, nombre y porcentaje.

3. **`DailyBalanceChart`** (`components/charts/daily-balance-chart.tsx`)
   - Corrige el corte izquierdo añadiendo `YAxis width={yAxisWidth}` con `formatCompactCurrency`.
   - `XAxis` con `minTickGap={tier === "compact" ? 28 : 16}` y formato día `"dd"`.
   - `<ReferenceLine y={0} strokeDasharray="3 3" />` para distinguir visualmente balance positivo y negativo.

### 3.3 Las 5 gráficas nuevas

4. **`BudgetVsActualChart`** (`components/charts/budget-vs-actual-chart.tsx`)
   - `BarChart` horizontal (`layout="vertical"`) con 2 barras por categoría:
     - `Límite` en tono neutro (`hsl(var(--muted-foreground) / 0.35)`).
     - `Gastado` coloreado por estado: `#22c55e` (`ok`), `#f59e0b` (`warning`), `#ef4444` (`exceeded`).
   - Altura dinámica: `Math.max(200, data.length * 56 + 44)` para que las barras no se compriman con muchos presupuestos.
   - `YAxis type="category"` con `width={tier === "compact" ? 88 : 130}` y truncado limpio (`slice(0, maxChars) + "…"`).
   - `XAxis type="number"` con `formatCompactCurrency`.
   - Tooltip exacto: Límite, Gastado, Restante/Excedido y `%` usado.

5. **`SavingsRateChart`** (`components/charts/savings-rate-chart.tsx`)
   - `AreaChart` de `savingsRate` (`%`) por mes con `connectNulls={false}` (meses sin ingresos dejan un hueco limpio).
   - `YAxis width={48}` con `tickFormatter={(v) => `${v}%`}`.
   - `<ReferenceLine y={0} />` marcado.
   - Ventana adaptativa 6/12 meses con `<Brush>` táctil si el historial excede la ventana.
   - Tooltip exacto: `% ahorrado`, monto ahorrado (`saved`), ingresos y gastos del mes.

6. **`WeekdaySpendingChart`** (`components/charts/weekday-spending-chart.tsx`)
   - `BarChart` de 7 barras (`Lun`–`Dom`) con el día de mayor gasto resaltado en `#ef4444` (o color primario de alerta) y el resto en tono más suave (`#f87171` / `opacity: 0.65`).
   - Eje Y compacto (`formatCompactCurrency`), altura `260px` en `compact` / `300px` en `medium`/`wide`.
   - Tooltip: total gastado ese día de la semana, número de transacciones y promedio por gasto.

7. **`CategoryTrendChart`** (`components/charts/category-trend-chart.tsx`)
   - `BarChart` apilado (`stackId="cat"`) con las Top 5 categorías + `"Otros"`.
   - Leyenda HTML interactiva (`ChartLegend` con toggle por serie) para aislar categorías específicas.
   - Ventana adaptativa 6/12 meses con `<Brush>` táctil si hay más meses.
   - Eje Y compacto (`formatCompactCurrency`) y tooltip ordenado por monto con desglose y total del mes.

8. **`WalletDistributionChart`** (`components/charts/wallet-distribution-chart.tsx`)
   - `BarChart` horizontal (`layout="vertical"`) con una barra por billetera activa usando `getColorValue(wallet.color)`.
   - Soporta saldos positivos y **negativos** (p. ej. tarjeta de crédito) mediante `<ReferenceLine x={0} />`, algo que una gráfica circular no puede representar sin distorsión.
   - Altura dinámica: `Math.max(180, wallets.length * 48 + 44)`.
   - `YAxis` truncado limpiamente (`width={tier === "compact" ? 88 : 130}`) y `XAxis` con `formatCompactCurrency`.
   - Tooltip exacto: saldo actual, tipo de billetera y `%` sobre el total de saldos positivos (si `balance > 0`).

### 3.4 Migración de importaciones
- Eliminar `components/report-charts.tsx` una vez actualizadas todas las importaciones dinámicas (`next/dynamic(..., { ssr: false })`) en `app/dashboard/reportes/page.tsx` para importar cada gráfica directamente desde `components/charts/<chart-name>`, logrando mejor code-splitting por pestaña y sin wrappers muertos.

---

## 4. Organización en UI y Export CSV

### 4.1 `/dashboard/reportes` (`app/dashboard/reportes/page.tsx`)
5 pestañas en `TabsList` envolvente/desplazable con touch targets ≥ 44px:

| Pestaña | Contenido | Export CSV |
|---|---|---|
| **Resumen** | Cards (Ingresos, Gastos, Balance) + `MonthlyTrendChart` + `SavingsRateChart` | `resumen-YYYY-MM.csv` (Mes, Ingresos, Gastos, Balance, Tasa ahorro %) |
| **Categorías** | Selector Gastos/Ingresos + `DonutBreakdownChart` + lista detallada + `CategoryTrendChart` | `categorias-YYYY-MM.csv` (Categoría, Total, Cantidad, %) |
| **Medio de Pago** | `DonutBreakdownChart` (gastos del mes) + lista + `WalletDistributionChart` (saldos actuales) | `fuentes-YYYY-MM.csv` (Medio de pago, Total, Cantidad, %) |
| **Presupuestos** | Resumen compacto (en meta / en alerta / excedidos) + `BudgetVsActualChart` + estado vacío con enlace a `/dashboard/presupuestos` | `presupuestos-YYYY-MM.csv` (Categoría, Límite, Gastado, Restante, %, Estado) |
| **Tendencia** | `DailyBalanceChart` + `WeekdaySpendingChart` | `tendencia-YYYY-MM.csv` (Fecha, Balance acumulado) |

### 4.2 Integración híbrida en otros módulos
- **`/dashboard/billeteras`** (`app/dashboard/billeteras/page.tsx`):
  - Agrega una tarjeta `"Distribución por billetera"` con `WalletDistributionChart` (lazy-loaded), alimentada directamente por `data.wallets` de `useBilleteras()`.
  - Solo se renderiza cuando `wallets.length >= 2` (si solo hay 0 o 1 billetera, se omite para no añadir ruido).
- **`/dashboard/presupuestos`** (`app/dashboard/presupuestos/page.tsx`):
  - Agrega una tarjeta `"Límite vs. gastado"` con `BudgetVsActualChart` (lazy-loaded), alimentada directamente por `budgets` de `useBudgets(periodo, fecha)`, mapeando cada `Budget` al formato `BudgetVsActualItem` para el período activo (`Día`, `Semana` o `Mes`).
  - Solo se renderiza cuando `budgets.length >= 1`.

### 4.3 Estados vacíos y manejo de errores
- Cada gráfica muestra un `EmptyState` claro cuando no tiene datos aplicables (p. ej. sin presupuestos en el mes, sin ingresos para tasa de ahorro, o todos los valores en 0).
- Ningún cálculo produce `NaN`, `Infinity` ni divisiones por cero (`income === 0`, `limit === 0`, totales en 0).

---

## 5. Estrategia de Pruebas

### 5.1 Pruebas unitarias (`vitest`)
- **`lib/__tests__/currency.test.ts`**:
  - `formatCompactCurrency`: valores en COP (`0`, `500`, `45000`, `1500000`, `-2300000`), USD y EUR.
- **`lib/__tests__/reports.test.ts`**:
  - `excludeTransfers`: descarta filas con `transferId` y conserva gastos/ingresos normales.
  - `buildSavingsRateTrend`: cálculo positivo, negativo (déficit) y `null` cuando `income === 0`.
  - `buildWeekdaySpending`: mapeo correcto Lunes (`0`) a Domingo (`6`) sin desfase UTC, promedio y días vacíos en `0`.
  - `buildCategoryMonthlyTrend`: selección de Top 5, agrupación en `"Otros"` y ausencia de `"Otros"` cuando hay ≤ 5 categorías.
  - `buildBudgetVsActual`: filtrado por `periodo === "mes"` y `periodKey === month`, conversión de moneda, umbrales `ok` (<80%), `warning` (80–99.9%) y `exceeded` (≥100%), orden descendente por `%`.

### 5.2 Pruebas E2E multidispositivo (`playwright`)
- Actualizar `e2e/helpers.ts` para que el mock de `/api/reportes` incluya `savingsRateTrend`, `weekdaySpending`, `categoryMonthlyTrend`, `budgetVsActual` y `walletBalances`, manteniendo el mock por defecto de `/api/presupuestos` en `{ budgets: [] }` para no alterar los tests existentes de estado vacío (los tests nuevos de gráfica en `/dashboard/presupuestos` sobreescriben esa ruta con presupuestos de prueba vía `page.route`).
- Extender `e2e/app.spec.ts` (desktop `1280×800`) y `e2e/mobile.spec.ts` (móvil `390×844` + nuevo bloque tablet `768×1024`) para:
  - Recorrer las 5 pestañas de `Reportes`, `Billeteras` y `Presupuestos`.
  - Verificar `scrollWidth <= clientWidth` en los 3 viewports.
  - Verificar en cada `<svg>` de gráfica visible que **ningún `<text>` sobresale** de los límites del contenedor SVG (ni por izquierda, derecha, arriba ni abajo).
