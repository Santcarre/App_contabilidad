import { expect, Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_SECRET } from "../playwright.config";

export const TEST_USER = {
  name: "Daniel Test",
  email: "dany@test.com",
  spreadsheetId: "fake-spreadsheet-id",
};

export async function loginAs(page: Page, email = TEST_USER.email) {
  // next-auth v5: salt = nombre de la cookie de sesión
  const token = await encode({
    token: {
      name: TEST_USER.name,
      email,
      picture: "",
      sub: email,
      accessToken: "fake-access-token",
      refreshToken: "fake-refresh-token",
      accessTokenExpires: Date.now() + 60 * 60 * 1000,
      spreadsheetId: TEST_USER.spreadsheetId,
    },
    secret: E2E_SECRET,
    salt: "authjs.session-token",
    maxAge: 30 * 24 * 60 * 60,
  });
  await page.context().addCookies([
    { name: "authjs.session-token", value: token, url: "http://localhost:3000" },
  ]);
}

const CATEGORIAS = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Mercado", type: "gasto", icon: "cart", color: "emerald-500", order: 0, active: true },
  { id: "11111111-1111-4111-8111-111111111112", name: "Salario", type: "ingreso", icon: "briefcase", color: "blue-500", order: 0, active: true },
];

const FUENTES = [
  { id: "22222222-2222-4222-8222-222222222221", name: "Efectivo", type: "efectivo", icon: "wallet", color: "amber-500", initialBalance: 100000, active: true },
  { id: "22222222-2222-4222-8222-222222222222", name: "Bancolombia", type: "banco", icon: "building-2", color: "blue-500", initialBalance: 0, active: true },
];

const REPORTE = {
  currencyBase: "COP",
  summary: { income: 2500000, expense: 1200000, balance: 1300000, prevIncome: 2000000, prevExpense: 1100000, prevBalance: 900000 },
  trend: [
    { month: "2026-07", income: 2000000, expense: 1100000, balance: 900000 },
    { month: "2026-08", income: 2500000, expense: 1200000, balance: 1300000 },
  ],
  categoryBreakdown: [
    { id: "11111111-1111-4111-8111-111111111111", name: "Mercado", color: "emerald-500", total: 800000, count: 4, percentage: 67 },
    { id: "11111111-1111-4111-8111-111111111113", name: "Transporte", color: "blue-500", total: 360000, count: 3, percentage: 30 },
    { id: "11111111-1111-4111-8111-111111111114", name: "Café", color: "amber-500", total: 40000, count: 2, percentage: 3 },
  ],
  sourceBreakdown: [
    { id: "22222222-2222-4222-8222-222222222221", name: "Efectivo", color: "amber-500", total: 1200000, count: 6, percentage: 100 },
  ],
  dailyBalance: [
    { date: "2026-08-01", balance: 500000 },
    { date: "2026-08-02", balance: 1300000 },
  ],
  savingsRateTrend: [
    { month: "2026-07", income: 2000000, expense: 1100000, saved: 900000, savingsRate: 45 },
    { month: "2026-08", income: 2500000, expense: 1200000, saved: 1300000, savingsRate: 52 },
  ],
  weekdaySpending: [
    { dayIndex: 0, label: "Lun", total: 200000, count: 2, average: 100000 },
    { dayIndex: 1, label: "Mar", total: 150000, count: 1, average: 150000 },
    { dayIndex: 2, label: "Mié", total: 100000, count: 1, average: 100000 },
    { dayIndex: 3, label: "Jue", total: 120000, count: 1, average: 120000 },
    { dayIndex: 4, label: "Vie", total: 380000, count: 3, average: 126666.67 },
    { dayIndex: 5, label: "Sáb", total: 200000, count: 2, average: 100000 },
    { dayIndex: 6, label: "Dom", total: 50000, count: 1, average: 50000 },
  ],
  categoryMonthlyTrend: {
    series: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Mercado", color: "emerald-500" },
      { id: "11111111-1111-4111-8111-111111111113", name: "Transporte", color: "blue-500" },
    ],
    points: [
      { month: "2026-07", "11111111-1111-4111-8111-111111111111": 700000, "11111111-1111-4111-8111-111111111113": 400000 },
      { month: "2026-08", "11111111-1111-4111-8111-111111111111": 800000, "11111111-1111-4111-8111-111111111113": 360000 },
    ],
  },
  budgetVsActual: [
    { id: "b1", categoryId: "11111111-1111-4111-8111-111111111111", categoryName: "Mercado", categoryColor: "emerald-500", limit: 700000, spent: 800000, remaining: -100000, percentage: 114.29, status: "exceeded" },
    { id: "b2", categoryId: "11111111-1111-4111-8111-111111111113", categoryName: "Transporte", categoryColor: "blue-500", limit: 400000, spent: 360000, remaining: 40000, percentage: 90, status: "warning" },
    { id: "b3", categoryId: "11111111-1111-4111-8111-111111111114", categoryName: "Café", categoryColor: "amber-500", limit: 100000, spent: 40000, remaining: 60000, percentage: 40, status: "ok" },
  ],
  walletBalances: [
    { id: "22222222-2222-4222-8222-222222222221", name: "Efectivo", type: "efectivo", icon: "wallet", color: "amber-500", balance: 1050000 },
    { id: "22222222-2222-4222-8222-222222222222", name: "Bancolombia", type: "banco", icon: "building-2", color: "blue-500", balance: 2500000 },
    { id: "22222222-2222-4222-8222-222222222223", name: "Tarjeta Crédito", type: "tarjeta", icon: "credit-card", color: "rose-500", balance: -450000 },
  ],
  netWorth: {
    walletsTotal: 3100000,
    receivableTotal: 400000,
    payableTotal: 900000,
    netWorth: 2600000,
  },
};

export async function expectChartsWithoutClipping(page: Page) {
  await page.waitForFunction(() => {
    const svgs = Array.from(document.querySelectorAll("svg"));
    return svgs.some((s) => {
      const r = s.getBoundingClientRect();
      return r.width > 100 && r.height > 100;
    });
  }, { timeout: 10_000 });
  await page.waitForTimeout(200);

  const result = await page.evaluate(() => {
    const overflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const charts = Array.from(document.querySelectorAll("svg"))
      .map((el) => ({ el, rect: el.getBoundingClientRect() }))
      .filter((c) => c.rect.width > 100 && c.rect.height > 100);

    const clipped: Array<{ text: string; chartW: number }> = [];
    let totalLabels = 0;

    for (const chart of charts) {
      const labels = Array.from(chart.el.querySelectorAll("text")).filter((t) => {
        const txt = t.textContent?.trim();
        if (!txt) return false;
        const r = t.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      totalLabels += labels.length;
      for (const label of labels) {
        const r = label.getBoundingClientRect();
        const tol = 2;
        if (
          r.left < chart.rect.left - tol ||
          r.right > chart.rect.right + tol ||
          r.top < chart.rect.top - tol ||
          r.bottom > chart.rect.bottom + tol
        ) {
          clipped.push({ text: label.textContent?.trim() ?? "", chartW: Math.round(chart.rect.width) });
        }
      }
    }

    return { overflowX, chartCount: charts.length, totalLabels, clipped };
  });

  expect(result.overflowX, "la página desborda horizontalmente").toBeLessThanOrEqual(0);
  expect(result.chartCount, "no se renderizó ninguna gráfica SVG").toBeGreaterThan(0);
  expect(result.totalLabels, "las gráficas no tienen etiquetas de texto visibles").toBeGreaterThan(0);
  expect(result.clipped, `etiquetas recortadas fuera del SVG: ${JSON.stringify(result.clipped)}`).toEqual([]);
}

export function mockApi(page: Page) {
  return page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    const json = (data: any) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

    // Sesión y signout: pasan al servidor real (la cookie forjada se decodifica ahí)
    if (path === "/api/auth/session" || path === "/api/auth/signout" || path === "/api/auth/providers") {
      return route.continue();
    }
    // Switch de usuario: next-auth hace fetch con redirect:false y espera { url }.
    // OJO: data.url debe ser ABSOLUTA (new URL(data.url) en next-auth lanza con relativas).
    if (path.startsWith("/api/auth/callback/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "http://localhost:3000/dashboard" }) });
    }
    // OJO: debe ir ANTES del catch-all /api/auth/ de abajo
    if (path === "/api/auth/users") {
      return json({ users: [
        { email: TEST_USER.email, name: TEST_USER.name, active: true },
        { email: "otro@test.com", name: "Otra Cuenta", active: false },
      ]});
    }
    if (path.startsWith("/api/auth/")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });

    if (path === "/api/configuracion") {
      if (method === "PUT") return json({ success: true });
      return json({ theme: "system", currencyBase: "COP", language: "es", dateFormat: "DD/MM/YYYY", budgetStrictMode: false, currencies: ["USD", "EUR"] });
    }
    if (path === "/api/categorias") {
      if (method === "POST") return json({ success: true, id: "new-cat" });
      return json({ categories: CATEGORIAS });
    }
    if (path === "/api/fuentes") {
      if (method === "POST") return json({ success: true, id: "new-src" });
      return json({ sources: FUENTES });
    }
    if (path === "/api/transacciones") {
      if (method === "POST") return json({ success: true, id: "tx-new", budgetAlert: null });
      if (method === "PUT") return json({ success: true });
      if (method === "DELETE") return json({ success: true });
      return json({
        transactions: [
          { id: "t1", type: "gasto", amountOriginal: 50000, currencyOriginal: "COP", amountBase: 50000, currencyBase: "COP", categoryId: CATEGORIAS[0].id, sourceId: FUENTES[0].id, date: "2026-08-10", note: "Supermercado", recurringId: "", categoryName: "Mercado", categoryIcon: CATEGORIAS[0].icon, categoryColor: CATEGORIAS[0].color, sourceName: "Efectivo", sourceIcon: FUENTES[0].icon, sourceColor: FUENTES[0].color },
          { id: "t2", type: "ingreso", amountOriginal: 2500000, currencyOriginal: "COP", amountBase: 2500000, currencyBase: "COP", categoryId: CATEGORIAS[1].id, sourceId: FUENTES[1].id, date: "2026-08-01", note: "Nómina", recurringId: "", categoryName: "Salario", categoryIcon: CATEGORIAS[1].icon, categoryColor: CATEGORIAS[1].color, sourceName: "Bancolombia", sourceIcon: FUENTES[1].icon, sourceColor: FUENTES[1].color },
          { id: "tx-out", type: "gasto", amountOriginal: 200000, currencyOriginal: "COP", amountBase: 200000, currencyBase: "COP", categoryId: "", sourceId: FUENTES[0].id, date: "2026-08-11", note: "Transferencia a Bancolombia", recurringId: "", categoryName: "Desconocida", categoryIcon: undefined, categoryColor: undefined, sourceName: "Efectivo", sourceIcon: FUENTES[0].icon, sourceColor: FUENTES[0].color, isTransfer: true, transferLinkId: "lnk1", transferPeerId: FUENTES[1].id, transferPeerName: "Bancolombia", transferPeerIcon: FUENTES[1].icon, transferPeerColor: FUENTES[1].color, transferDirection: "out" },
          { id: "tx-in", type: "ingreso", amountOriginal: 200000, currencyOriginal: "COP", amountBase: 200000, currencyBase: "COP", categoryId: "", sourceId: FUENTES[1].id, date: "2026-08-11", note: "Transferencia desde Efectivo", recurringId: "", categoryName: "Desconocida", categoryIcon: undefined, categoryColor: undefined, sourceName: "Bancolombia", sourceIcon: FUENTES[1].icon, sourceColor: FUENTES[1].color, isTransfer: true, transferLinkId: "lnk1", transferPeerId: FUENTES[0].id, transferPeerName: "Efectivo", transferPeerIcon: FUENTES[0].icon, transferPeerColor: FUENTES[0].color, transferDirection: "in" },
        ],
        total: 4,
        limit: 25,
        offset: 0,
      });
    }
    if (path === "/api/transacciones/transferencia") {
      if (method === "POST") return json({ success: true });
      return route.fulfill({ status: 405, contentType: "application/json", body: JSON.stringify({ error: "Método no permitido" }) });
    }
    if (path === "/api/reportes") return json(REPORTE);
    if (path === "/api/billeteras") {
      return json({
        currencyBase: "COP",
        today: "2026-08-15",
        wallets: [
          {
            id: FUENTES[0].id, name: "Efectivo", type: "efectivo", icon: "wallet", color: "amber-500",
            startOfDay: 100000, dayIncome: 1000000, dayExpense: 50000, balance: 1050000,
            transactions: [
              { id: "t1", type: "gasto", amountOriginal: 50000, currencyOriginal: "COP", amountBase: 50000, date: "2026-08-15", sourceId: FUENTES[0].id, categoryName: "Mercado", note: "Supermercado" },
              { id: "t2", type: "ingreso", amountOriginal: 1000000, currencyOriginal: "COP", amountBase: 1000000, date: "2026-08-15", sourceId: FUENTES[0].id, categoryName: "Freelance", note: "Pago proyecto" },
              { id: "t3", type: "gasto", amountOriginal: 30000, currencyOriginal: "COP", amountBase: 30000, date: "2026-08-12", sourceId: FUENTES[0].id, categoryName: "Transporte", note: "Domicilio" },
              { id: "tx-out", type: "gasto", amountOriginal: 200000, currencyOriginal: "COP", amountBase: 200000, date: "2026-08-15", sourceId: FUENTES[0].id, categoryName: undefined, note: "Transferencia a Bancolombia", transferId: `lnk1::${FUENTES[1].id}::out` },
            ],
          },
          {
            id: FUENTES[1].id, name: "Bancolombia", type: "banco", icon: "building-2", color: "blue-500",
            startOfDay: 0, dayIncome: 0, dayExpense: 0, balance: 0,
            transactions: [
              { id: "tx-in", type: "ingreso", amountOriginal: 200000, currencyOriginal: "COP", amountBase: 200000, date: "2026-08-15", sourceId: FUENTES[1].id, categoryName: undefined, note: "Transferencia desde Efectivo", transferId: `lnk1::${FUENTES[0].id}::in` },
            ],
          },
        ],
      });
    }
    if (path === "/api/recurrentes") return json({ recurrents: [] });
    if (path === "/api/presupuestos") return json({ budgets: [] });
    if (path === "/api/deudas") {
      if (method === "POST") return json({ success: true, id: "33333333-3333-4333-8333-333333333399" });
      if (method === "PUT") return json({ success: true });
      if (method === "DELETE") return json({ success: true });
      return json({
        currencyBase: "COP",
        today: "2026-08-15",
        summary: {
          totalPayable: 900000,
          totalReceivable: 400000,
          netDebts: -500000,
          activeCount: 2,
          overdueCount: 0,
          dueSoonCount: 1,
        },
        debts: [
          {
            id: "33333333-3333-4333-8333-333333333301",
            direction: "debo",
            counterparty: "Bancolombia",
            description: "Préstamo moto",
            principalOriginal: 1000000,
            currencyOriginal: "COP",
            interestRate: 2,
            totalInstallments: 10,
            startDate: "2026-01-01",
            dueDate: "2026-08-20",
            status: "activa",
            createdAt: "2026-01-01T10:00:00Z",
            updatedAt: "2026-08-01T10:00:00Z",
            paidPrincipal: 100000,
            paidInterest: 20000,
            remainingPrincipal: 900000,
            principalBase: 1000000,
            paidPrincipalBase: 100000,
            paidInterestBase: 20000,
            remainingBase: 900000,
            progressPct: 10,
            paidInstallments: 1,
            dueStatus: "proxima",
            daysUntilDue: 5,
          },
          {
            id: "33333333-3333-4333-8333-333333333302",
            direction: "me_deben",
            counterparty: "María López",
            description: "Préstamo viaje",
            principalOriginal: 400000,
            currencyOriginal: "COP",
            interestRate: null,
            totalInstallments: null,
            startDate: "2026-07-01",
            dueDate: "2026-09-30",
            status: "activa",
            createdAt: "2026-07-01T10:00:00Z",
            updatedAt: "2026-07-01T10:00:00Z",
            paidPrincipal: 0,
            paidInterest: 0,
            remainingPrincipal: 400000,
            principalBase: 400000,
            paidPrincipalBase: 0,
            paidInterestBase: 0,
            remainingBase: 400000,
            progressPct: 0,
            paidInstallments: 0,
            dueStatus: "al_dia",
            daysUntilDue: 46,
          },
        ],
        payments: [
          {
            id: "44444444-4444-4444-8444-444444444401",
            debtId: "33333333-3333-4333-8333-333333333301",
            debtCounterparty: "Bancolombia",
            debtDirection: "debo",
            amountOriginal: 120000,
            principalPortion: 100000,
            interestPortion: 20000,
            currencyOriginal: "COP",
            amountBase: 120000,
            date: "2026-08-01",
            sourceId: FUENTES[0].id,
            sourceName: "Efectivo",
            sourceIcon: FUENTES[0].icon,
            sourceColor: FUENTES[0].color,
            note: "Cuota 1",
            createdAt: "2026-08-01T10:00:00Z",
          },
        ],
      });
    }
    if (path === "/api/deudas/abonos") {
      if (method === "POST") return json({ success: true, id: "44444444-4444-4444-8444-444444444499", debtStatus: "activa" });
      if (method === "DELETE") return json({ success: true });
    }
    if (path === "/api/exchange-rates") return json({ rates: [], baseCurrency: "COP", currencies: ["COP", "USD", "EUR"] });

    // Ruta no cubierta: 404 en vez de {} silencioso — un typo en un endpoint
    // futuro debe fallar el test, no dar un falso positivo.
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "mock sin definir" }) });
  });
}
