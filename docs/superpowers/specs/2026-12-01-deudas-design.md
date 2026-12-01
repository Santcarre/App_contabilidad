# Especificación de Diseño: Módulo de Deudas y Abonos-Deuda

**Fecha:** 2026-12-01
**Estado:** Aprobado en conversación — pendiente de revisión final del spec
**Alcance:** `app-contabilidad` (`lib/`, `app/api/deudas/`, `app/api/reportes/`, `hooks/`, `components/debts/`, `components/layout/sidebar.tsx`, `app/dashboard/{deudas,page,reportes}/`, tests unitarios y E2E)

---

## 1. Objetivo y Contexto

Incorporar un módulo completo de **Deudas** (`/dashboard/deudas`) con su subsección dedicada **Abonos-Deuda** para gestionar tanto deudas **Por pagar (`debo`)** como cuentas **Por cobrar (`me_deben`)**, sincronizado con `Transacciones` y `Billeteras`, con soporte multi-moneda, cuotas opcionales, intereses opcionales (capital vs. interés), alertas de vencimiento y cálculo de **Patrimonio neto** en `Inicio` y `Reportes`.

### Criterios de éxito
- Migración transparente: cuentas existentes con el Spreadsheet original de 7 hojas crean automáticamente `Deudas` y `AbonosDeuda` al primer acceso sin intervención manual; cuentas nuevas las reciben en `getOrCreateUserSheet()`.
- Saldo pendiente y cuotas pagadas siempre derivados de `principalOriginal − sum(abonos.principalPortion)` (fuente única de verdad).
- Sincronización íntegra con `Transacciones` y `Billeteras`:
  - Abonos con `affectWallet = true` crean la transacción real (`gasto` si `debo`, `ingreso` si `me_deben`) por `capital + interés`; al borrar un abono, se borra su transacción enlazada y se reactiva la deuda si estaba `"pagada"`.
  - Al crear una deuda, el usuario elige si es deuda previa (`affectWallet = false`) o si mueve una billetera hoy (`affectWallet = true`, creando `ingreso` si `debo` o `gasto` si `me_deben`).
- Diseño responsive sin desbordamiento horizontal (`scrollWidth <= clientWidth`) en móvil (`390px`), tablet (`768px`) y desktop (`1280px`).
- Cobertura con pruebas unitarias (`vitest`) y E2E (`playwright`).

---

## 2. Esquema de Google Sheets y Migración Automática

### 2.1 Hoja `Deudas` (`A:N`, 14 columnas, fila 1 congelada)

| Col | Campo | Tipo | Notas |
|---|---|---|---|
| A | `id` | UUID | PK |
| B | `direction` | `"debo"` \| `"me_deben"` | Dirección de la deuda |
| C | `counterparty` | string (1–80) | Persona o entidad |
| D | `description` | string (0–200) | Concepto / motivo opcional |
| E | `principalOriginal` | number (> 0) | Capital inicial en moneda de la deuda |
| F | `currencyOriginal` | string | Código en `SUPPORTED_CURRENCIES` (COP, USD, EUR, etc.) |
| G | `interestRate` | number \| `""` | Tasa mensual `%` opcional (`0–100`) |
| H | `totalInstallments` | integer \| `""` | Número de cuotas opcional (`1–600`) |
| I | `startDate` | `YYYY-MM-DD` | Fecha de inicio |
| J | `dueDate` | `YYYY-MM-DD` \| `""` | Fecha límite / vencimiento opcional |
| K | `status` | `"activa"` \| `"pagada"` \| `"cancelada"` | Estado actual |
| L | `initialTransactionId` | UUID \| `""` | Transacción creada si `affectWallet = true` al registrar la deuda |
| M | `createdAt` | ISO8601 | Timestamp creación |
| N | `updatedAt` | ISO8601 | Timestamp última edición |

### 2.2 Hoja `AbonosDeuda` (`A:K`, 11 columnas, fila 1 congelada)

| Col | Campo | Tipo | Notas |
|---|---|---|---|
| A | `id` | UUID | PK |
| B | `debtId` | UUID | FK → `Deudas.id` |
| C | `amountOriginal` | number (> 0) | `round2(principalPortion + interestPortion)` |
| D | `principalPortion` | number (>= 0) | Porción aplicada a capital |
| E | `interestPortion` | number (>= 0) | Porción aplicada a intereses |
| F | `currencyOriginal` | string | Heredada de la deuda |
| G | `sourceId` | UUID \| `""` | FK → `Fuentes.id` (vacío si `affectWallet = false`) |
| H | `date` | `YYYY-MM-DD` | Fecha del abono |
| I | `note` | string (0–300) | Nota opcional |
| J | `transactionId` | UUID \| `""` | FK → `Transacciones.id` |
| K | `createdAt` | ISO8601 | Timestamp creación |

### 2.3 Migración automática (`lib/google-sheets.ts`, `lib/sheets-migration.ts`, `lib/get-or-create-user-sheet.ts`)
- En `SheetsClient` (`lib/google-sheets.ts`), añadir:
  - `getSheetTitles(): Promise<string[]>`
  - `createSheetsWithHeaders(specs: Array<{ title: string; headers: string[] }>): Promise<void>`: crea las hojas faltantes en un solo `spreadsheets.batchUpdate` (`addSheet` con `frozenRowCount: 1`) y escribe sus filas de encabezados en un `values.batchUpdate`.
- En `lib/sheets-migration.ts`, añadir `ensureDebtsSheets(sheets: SheetsClient, spreadsheetId: string): Promise<void>`:
  - Mantiene un `Set<string>` en memoria (`migratedSpreadsheets`) para evitar consultar metadatos en llamadas repetidas dentro de la misma instancia del servidor.
  - Si faltan `Deudas` o `AbonosDeuda`, llama `sheets.createSheetsWithHeaders(...)` solo para las hojas faltantes.
- En `lib/get-or-create-user-sheet.ts`, agregar `Deudas` y `AbonosDeuda` tanto en la lista de `sheets` al crear el Spreadsheet como en `writeHeadersAndSeed()`.

---

## 3. Motor Financiero Puro (`lib/debts.ts`)

### 3.1 Tipos
```ts
export type DebtDirection = "debo" | "me_deben";
export type DebtStatus = "activa" | "pagada" | "cancelada";
export type DebtDueStatus = "vencida" | "proxima" | "al_dia" | "sin_fecha" | "pagada" | "cancelada";

export interface DebtRecord {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  description?: string;
  principalOriginal: number;
  currencyOriginal: string;
  interestRate?: number | null;
  totalInstallments?: number | null;
  startDate: string;
  dueDate?: string | null;
  status: DebtStatus;
  initialTransactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPaymentRecord {
  id: string;
  debtId: string;
  amountOriginal: number;
  principalPortion: number;
  interestPortion: number;
  currencyOriginal: string;
  sourceId?: string;
  date: string;
  note?: string;
  transactionId?: string;
  createdAt: string;
}

export interface DebtSummary extends DebtRecord {
  paidPrincipal: number;
  paidInterest: number;
  remainingPrincipal: number;
  progressPct: number;
  paidInstallments: number;
  dueStatus: DebtDueStatus;
  daysUntilDue: number | null;
  principalBase: number;
  remainingBase: number;
  paidPrincipalBase: number;
  paidInterestBase: number;
}

export interface DebtsOverview {
  totalPayable: number;
  totalReceivable: number;
  netDebts: number; // totalReceivable - totalPayable
  activeCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

export interface NetWorthSummary {
  walletsTotal: number;
  receivableTotal: number;
  payableTotal: number;
  netWorth: number; // walletsTotal + receivableTotal - payableTotal
}
```

### 3.2 Funciones puras
1. **`computeDueStatus(debt, remainingPrincipal, today)`**:
   - Si `debt.status === "cancelada"` → `{ dueStatus: "cancelada", daysUntilDue: null }`.
   - Si `debt.status === "pagada"` o `remainingPrincipal <= 0` → `{ dueStatus: "pagada", daysUntilDue: null }`.
   - Si `!debt.dueDate` → `{ dueStatus: "sin_fecha", daysUntilDue: null }`.
   - Calcula diferencia en días con fecha local (`new Date(y, m - 1, d)` sin desfase UTC):
     - `< 0` → `"vencida"`
     - `0..7` → `"proxima"`
     - `> 7` → `"al_dia"`
2. **`computeDebtSummary(debt, paymentsForDebt, currencyBase, rateRows, today)`**:
   - `paidPrincipal = round2(sum(p.principalPortion))`
   - `paidInterest = round2(sum(p.interestPortion))`
   - `remainingPrincipal = Math.max(0, round2(debt.principalOriginal - paidPrincipal))`
   - `progressPct = debt.principalOriginal > 0 ? Math.min(100, round2((paidPrincipal / debt.principalOriginal) * 100)) : 100`
   - `paidInstallments = paymentsForDebt.length`
   - Convierte `principalOriginal`, `remainingPrincipal`, `paidPrincipal` y `paidInterest` a `currencyBase` usando `convertAmountToBase(..., today, rateRows)`.
3. **`sortDebtsByUrgency(debts: DebtSummary[]): DebtSummary[]`**:
   - Orden de prioridad: `vencida` → `proxima` → `al_dia` → `sin_fecha` → `pagada` → `cancelada`; desempate por `dueDate` ascendente y luego `remainingBase` descendente.
4. **`summarizeDebts(debts: DebtSummary[]): DebtsOverview`**:
   - Suma `remainingBase` solo de deudas con `status === "activa"` y `remainingPrincipal > 0`, diferenciando `debo` (`totalPayable`) y `me_deben` (`totalReceivable`).
   - Cuenta `activeCount`, `overdueCount` (`dueStatus === "vencida"`) y `dueSoonCount` (`dueStatus === "proxima"`).
5. **`suggestPaymentBreakdown(debt: Pick<DebtSummary, "remainingPrincipal" | "interestRate" | "totalInstallments" | "paidInstallments">)`**:
   - `suggestedInterest = debt.interestRate && debt.interestRate > 0 ? round2(debt.remainingPrincipal * (debt.interestRate / 100)) : 0`.
   - Si `debt.totalInstallments && debt.totalInstallments > 0`: `remainingInstallments = Math.max(1, debt.totalInstallments - debt.paidInstallments)`, `suggestedPrincipal = round2(Math.min(debt.remainingPrincipal, debt.remainingPrincipal / remainingInstallments))`.
   - Si no tiene cuotas: `suggestedPrincipal = null` (el formulario deja el campo libre para que el usuario ingrese el abono o pulse *"Liquidar total"*).
6. **`computeNetWorth(walletsTotal: number, debts: DebtSummary[]): NetWorthSummary`**:
   - Usa `summarizeDebts(debts)` y calcula `netWorth = round2(walletsTotal + receivableTotal - payableTotal)`.

---

## 4. Validación, API y Hooks

### 4.1 Validación Zod (`lib/validation.ts`)
- `supportedCurrencyCodes`: códigos de `SUPPORTED_CURRENCIES` (`lib/currency.ts`).
- `debtSchema`:
  - `direction`: `z.enum(["debo", "me_deben"])`
  - `counterparty`: `z.string().trim().min(1).max(80)`
  - `description`: `z.string().trim().max(200).optional().nullable()`
  - `principalOriginal`: `z.number().positive().max(999_999_999).multipleOf(0.01)`
  - `currencyOriginal`: `z.string().refine((c) => supportedCurrencyCodes.includes(c))`
  - `interestRate`: `z.number().min(0).max(100).optional().nullable()`
  - `totalInstallments`: `z.number().int().min(1).max(600).optional().nullable()`
  - `startDate`: `YYYY-MM-DD`
  - `dueDate`: `YYYY-MM-DD` opcional/nullable; `.refine` asegura `!dueDate || dueDate >= startDate`.
  - `affectWallet`: `z.boolean().default(false)`
  - `sourceId`: `z.string().uuid().optional().nullable()` (`.refine` exige `sourceId` si `affectWallet === true`).
  - `categoryId`: `z.string().uuid().optional().nullable()`
- `debtUpdateSchema`: mismos campos editables (`counterparty`, `description`, `principalOriginal`, `interestRate`, `totalInstallments`, `startDate`, `dueDate`, `status: z.enum(["activa", "pagada", "cancelada"]).optional()`).
- `debtPaymentSchema`:
  - `debtId`: `z.string().uuid()`
  - `principalPortion`: `z.number().min(0).max(999_999_999).multipleOf(0.01)`
  - `interestPortion`: `z.number().min(0).max(999_999_999).multipleOf(0.01).default(0)`
  - `.refine` exige `principalPortion + interestPortion > 0`.
  - `affectWallet`: `z.boolean().default(true)`
  - `sourceId`: `z.string().uuid().optional().nullable()` (`.refine` exige `sourceId` si `affectWallet === true`).
  - `categoryId`: `z.string().uuid().optional().nullable()`
  - `date`: `YYYY-MM-DD`
  - `note`: `z.string().trim().max(300).optional().nullable()`

### 4.2 Endpoints REST
1. **`GET /api/deudas`** (`app/api/deudas/route.ts`):
   - Acepta `today=YYYY-MM-DD` (fallback fecha local del servidor).
   - Ejecuta `ensureDebtsSheets(sheets, spreadsheetId)` y **1 solo `batchGet`** (`Deudas!A:N`, `AbonosDeuda!A:K`, `Fuentes!A:H`, `Configuracion!A:C`, `TasasCambio!A:F`).
   - Enriquece cada abono con `debtCounterparty`, `debtDirection`, `sourceName`, `sourceIcon`, `sourceColor`, y `amountBase` convertido a `currencyBase`.
   - Ordena `payments` por `date` desc, `createdAt` desc.
   - Devuelve `{ debts, payments, summary, currencyBase, today }`.
2. **`POST /api/deudas`**:
   - Valida `debtSchema` y asegura hojas con `ensureDebtsSheets`.
   - Si `affectWallet === true`: valida que exista tasa de cambio en `TasasCambio` si `currencyOriginal !== currencyBase` (responde `400` claro si falta), calcula `amountBase` con `convertAmountToBase`, inserta transacción en `Transacciones` (14 cols `A:N` con `TransferId = ""`, `type = direction === "debo" ? "ingreso" : "gasto"`, nota `"Préstamo recibido: <counterparty>"` o `"Préstamo otorgado: <counterparty>"` + descripción si existe) y guarda `initialTransactionId`.
   - Inserta fila en `Deudas` con `status = "activa"`.
3. **`PUT /api/deudas`**:
   - Recibe `{ id, ...debtUpdateSchema }`.
   - Verifica que `principalOriginal >= paidPrincipal` (si es menor, responde `400` explicando que ya hay abonos superiores).
   - Actualiza la fila en `Deudas` (si `principalOriginal === paidPrincipal`, actualiza `status` a `"pagada"`).
4. **`DELETE /api/deudas?id=<uuid>`**:
   - Si existen filas en `AbonosDeuda` con ese `debtId`, responde `409 Conflict` (`"Esta deuda tiene abonos registrados. Elimina primero sus abonos o márcala como cancelada."`).
   - Si no tiene abonos, borra la fila de `Deudas` y, si tenía `initialTransactionId`, busca y elimina esa fila en `Transacciones`.
5. **`POST /api/deudas/abonos`** (`app/api/deudas/abonos/route.ts`):
   - Valida `debtPaymentSchema`, lee `Deudas`, `AbonosDeuda`, `Configuracion` y `TasasCambio` en **1 `batchGet`**.
   - Verifica que la deuda existe, está `"activa"` y `principalPortion <= remainingPrincipal + 0.01` (si excede, `400`).
   - Calcula `amountOriginal = round2(principalPortion + interestPortion)`.
   - Si `affectWallet === true`: valida que exista tasa si `currencyOriginal !== currencyBase`, calcula `amountBase` con `convertAmountToBase`, inserta transacción en `Transacciones` (14 cols `A:N` con `TransferId = ""`, `type = direction === "debo" ? "gasto" : "ingreso"`, `sourceId`, `categoryId || ""`, nota `"Abono deuda: <counterparty>"` o `"Cobro deuda: <counterparty>"` + nota del usuario si existe).
   - Inserta fila en `AbonosDeuda` con `transactionId`.
   - Si `round2(remainingPrincipal - principalPortion) <= 0.005`, actualiza columna `K` (`status`) de esa deuda a `"pagada"` en `Deudas`.
6. **`DELETE /api/deudas/abonos?id=<uuid>`**:
   - Lee `AbonosDeuda`, `Deudas` y `Transacciones` (si tiene `transactionId`).
   - Elimina la fila en `AbonosDeuda`.
   - Si tenía `transactionId`, elimina esa fila en `Transacciones`.
   - Si la deuda asociada estaba en `status === "pagada"`, la reactiva a `"activa"` en `Deudas`.
7. **`GET /api/reportes`** (`app/api/reportes/route.ts`):
   - Ejecuta `ensureDebtsSheets(sheets, spreadsheetId)` y añade `"Deudas!A:N"` y `"AbonosDeuda!A:K"` al mismo `batchGet`.
   - Calcula `netWorth = computeNetWorth(walletsTotal, debtSummaries)` y lo incluye en la respuesta JSON (`ReportData.netWorth`).

### 4.3 Hooks (`hooks/use-debts.ts`)
- Exporta `EnrichedDebtPayment`, `DebtsResponse`, `useDebts()`, `useCreateDebt()`, `useUpdateDebt()`, `useDeleteDebt()`, `useCreateDebtPayment()`, `useDeleteDebtPayment()` e `invalidateDebtQueries(qc)`.
- `invalidateDebtQueries(qc)` invalida `["debts"]`, `["transactions"]`, `["billeteras"]` y `["reports"]`.
- Todas las mutaciones usan `apiRequest` (soporte offline queue + toasts en español).

---

## 5. Interfaz de Usuario

### 5.1 Navegación (`components/layout/sidebar.tsx`)
- Añadir `{ name: "Deudas", href: "/dashboard/deudas", icon: HandCoins }` justo debajo de `Billeteras`.

### 5.2 Página `/dashboard/deudas` (`app/dashboard/deudas/page.tsx`)
- **Cabecera**: título `"Deudas"`, subtítulo `"Controla lo que debes, lo que te deben y tus abonos"`, botones `"Registrar abono"` (deshabilitado si no hay deudas activas) y `"Nueva deuda"`.
- **3 cards KPI** (`grid gap-4 md:grid-cols-3`):
  - **Por pagar** (rojo): `summary.totalPayable` + conteo de activas + badges si `overdueCount > 0` o `dueSoonCount > 0`.
  - **Por cobrar** (verde): `summary.totalReceivable` + conteo de activas.
  - **Balance de deudas** (verde/rojo): `summary.netDebts` (`Por cobrar − Por pagar`).
- **Tabs principales** (`Por pagar` | `Por cobrar` | `Abonos-Deuda`):
  - En **`Por pagar`** y **`Por cobrar`**:
    - Filtro de estado (`Activas` / `Pagadas` / `Todas`, default `Activas`).
    - Grid de tarjetas (`grid gap-4 md:grid-cols-2 xl:grid-cols-3`): cada tarjeta muestra contraparte, concepto, badge de vencimiento (`Vencida` / `Vence pronto` / `Al día` / `Pagada`), saldo pendiente (en moneda original + equivalente en `currencyBase` si difiere), barra de progreso `%`, cuotas (`3 / 12` si aplica), intereses acumulados si `paidInterest > 0`, y botones táctiles (`min-h-[40px]`): **Abonar / Registrar cobro** (si está activa), **Detalle**, **Editar** y **Eliminar**.
  - En **`Abonos-Deuda`**:
    - Filtros: selector de deuda (`Todas las deudas` o una específica), selector de tipo (`Todos` / `Pagos realizados` / `Cobros recibidos`) y botón **Exportar CSV** (`abonos-deuda.csv`).
    - Desktop (`hidden md:block`): tabla con `Fecha`, `Deuda`, `Tipo`, `Capital`, `Interés`, `Total`, `Medio de pago`, `Nota`, `Acciones` (eliminar).
    - Móvil (`md:hidden`): `MobileList` / `MobileCard` (`components/layout/mobile-list.tsx`) con los mismos datos y botón eliminar, sin overflow horizontal.

### 5.3 Diálogos modulares (`components/debts/`)
- **`debt-form-dialog.tsx`**: crear o editar deuda (`max-h-[90dvh] overflow-y-auto`). Selector `Debo / Me deben`, Contraparte, Concepto, `MoneyField` + `CurrencySelect`, Tasa interés `%` mensual opcional, Cuotas totales opcional, Fecha inicio, Fecha vencimiento opcional. En modo creación: `Switch` *"Afecta billetera hoy"* que despliega selector de Medio de Pago (requerido si activo).
- **`debt-payment-dialog.tsx`**: registrar abono/cobro (`max-h-[90dvh] overflow-y-auto`). Selector de deuda activa (preseleccionada si se abrió desde una tarjeta), resumen de saldo pendiente + botón *"Liquidar total"*, campos `MoneyField` para **Abono a capital** e **Interés** prellenados con `suggestPaymentBreakdown()`, total del abono en vivo, `Switch` *"Registrar en billetera"* (activo por defecto) + Medio de Pago, Fecha y Nota.
- **`debt-detail-dialog.tsx`**: detalle completo de la deuda (capital inicial, capital pagado, intereses pagados, saldo pendiente, barra de progreso, fechas/cuotas) y lista de sus abonos con botón para registrar nuevo abono o revertir un abono existente.

### 5.4 Patrimonio Neto en `Inicio` y `Reportes`
- **`/dashboard`** (`app/dashboard/page.tsx`): tarjeta **"Patrimonio neto"** debajo de las 3 cards de período, alimentada por `report?.netWorth`, mostrando el monto total (`Billeteras + Por cobrar − Por pagar`), los 3 subtotales en fila responsiva y enlaces rápidos a `/dashboard/billeteras` y `/dashboard/deudas`.
- **`/dashboard/reportes`** (`app/dashboard/reportes/page.tsx`, pestaña `Resumen`): tarjeta **"Patrimonio neto"** con el mismo desglose (`Billeteras`, `Por cobrar`, `Por pagar` y total neto).

---

## 6. Estrategia de Pruebas

### 6.1 Pruebas unitarias (`vitest`)
- **`lib/__tests__/debts.test.ts`**:
  - `computeDueStatus`: `vencida`, `proxima` (hoy y +7 días), `al_dia` (+8 días), `sin_fecha`, `pagada`, `cancelada`, sin desfase UTC.
  - `computeDebtSummary`: saldo pendiente, progreso acotado a `100%`, cuotas pagadas, intereses acumulados, conversión multi-moneda (`USD → COP`).
  - `suggestPaymentBreakdown`: con tasa de interés y cuotas, sin cuotas, sin interés, y sin exceder `remainingPrincipal`.
  - `summarizeDebts` y `computeNetWorth`: cálculo correcto con deudas activas, pagadas y canceladas (solo activas suman) + billeteras con saldo negativo.
  - `sortDebtsByUrgency`: orden correcto de urgencia.
- **`lib/__tests__/validation.test.ts`**:
  - `debtSchema`: válido con/sin cuotas e intereses, rechazo de `dueDate < startDate`, rechazo de `affectWallet: true` sin `sourceId`, aceptación de monedas de `SUPPORTED_CURRENCIES`.
  - `debtPaymentSchema`: rechazo de `principalPortion === 0 && interestPortion === 0`, rechazo de `affectWallet: true` sin `sourceId`, aceptación de abono solo a intereses o solo a capital.
- **`lib/__tests__/reports.test.ts`**:
  - `invalidateDebtQueries` invalida `["debts"]`, `["transactions"]`, `["billeteras"]` y `["reports"]`.

### 6.2 Pruebas E2E (`playwright`)
- Actualizar `e2e/helpers.ts` con mocks para `/api/deudas`, `/api/deudas/abonos` y `netWorth` en `/api/reportes`.
- Crear **`e2e/deudas.spec.ts`**:
  - Visualizar KPIs, pestañas `Por pagar`, `Por cobrar` y `Abonos-Deuda`.
  - Crear nueva deuda (con y sin `affectWallet`).
  - Registrar abono con capital + interés y verificar toast + actualización.
  - Abrir detalle de deuda y eliminar un abono.
  - Verificar tarjeta `"Patrimonio neto"` en `/dashboard` y `/dashboard/reportes`.
- Extender **`e2e/mobile.spec.ts`**:
  - Verificar `/dashboard/deudas` (las 3 pestañas: `Por pagar`, `Por cobrar`, `Abonos-Deuda`) sin overflow horizontal en móvil (`390×844`) y tablet (`768×1024`).
