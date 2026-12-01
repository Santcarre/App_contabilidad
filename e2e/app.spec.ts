import { test, expect } from "@playwright/test";
import { expectChartsWithoutClipping, loginAs, mockApi } from "./helpers";

test.describe("flujo principal (login → dashboard → transacción → reportes → logout)", () => {
  test("sin sesión redirige a /auth/login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/auth\/login/);
    await expect(page.getByText("Inicia sesión con tu cuenta de Google")).toBeVisible();
  });

  test("dashboard carga con datos reales (mockeados)", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard");
    await expect(page.getByText("Ingresos del mes")).toBeVisible();
    await expect(page.getByText(/1\.300\.000/).first()).toBeVisible();

    await page.getByRole("tab", { name: "Día" }).click();
    await expect(page.getByText("Ingresos de hoy")).toBeVisible();
    await expect(page.getByText("Gastos de hoy")).toBeVisible();

    await page.getByRole("tab", { name: "Semana" }).click();
    await expect(page.getByText("Ingresos de la semana")).toBeVisible();
    await expect(page.getByText("Gastos de la semana")).toBeVisible();

    await page.getByRole("tab", { name: "Mes" }).click();
    await expect(page.getByText("Ingresos del mes")).toBeVisible();
  });

  test("dashboard muestra las últimas transacciones", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard");
    await expect(page.getByText("Últimas transacciones")).toBeVisible();
    await expect(page.getByText("Supermercado")).toBeVisible();
    await expect(page.getByText("Nómina")).toBeVisible();
    await expect(page.getByText("Ver todas")).toBeVisible();
    await expect(page.getByText("COP", { exact: true }).first()).toBeVisible();
  });

  test("detalle de transacción: click en la fila abre los detalles completos", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Ver detalles de Supermercado" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Supermercado").first()).toBeVisible();
    await expect(dialog.getByText("Gasto", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Mercado", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Efectivo", { exact: true })).toBeVisible();
    await expect(dialog.getByText("COP", { exact: true })).toBeVisible();
    await expect(dialog.getByText("50.000")).toBeVisible();

    await page.getByRole("button", { name: /Cerrar/ }).click();
    await expect(dialog).toBeHidden();
  });

  test("crear transacción: formulario válido → toast + redirección", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/transacciones/nueva");
    await expect(page.getByRole("heading", { name: /nuevo gasto/i })).toBeVisible();

    await page.getByLabel("Monto").fill("75.000");
    await page.getByText("Seleccionar categoría", { exact: true }).click();
    await page.getByText("Mercado", { exact: true }).click();
    await page.getByText("Seleccionar medio de pago", { exact: true }).click();
    await page.getByText("Efectivo", { exact: true }).click();

    await page.getByRole("button", { name: "Guardar transacción" }).click();
    await expect(page.getByText("Transacción creada")).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/transacciones$/);
  });

  test("lista de transacciones muestra filas y filtros", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/transacciones");
    // Scoped a la tabla: el card list móvil también contiene esos textos (oculto en desktop)
    const table = page.locator("table");
    await expect(table.getByText("Supermercado")).toBeVisible();
    await expect(table.getByText("Nómina")).toBeVisible();
    await expect(page.getByText("4 transacciones")).toBeVisible();
  });

  test("detalle de transacción desde la lista: click en la fila abre el diálogo", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/transacciones");
    const table = page.locator("table");
    await table.getByText("Supermercado").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Supermercado" })).toBeVisible();
    await expect(dialog.getByText("Monto")).toBeVisible();
    await expect(dialog.getByText("50.000")).toBeVisible();
    await expect(dialog.getByText("Gasto", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Mercado", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Efectivo", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Cerrar/ }).click();
    await expect(dialog).toBeHidden();
  });

  test("presupuestos: selector de período diario/semanal/mensual", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/presupuestos");
    await expect(page.getByRole("tab", { name: "Día" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Semana" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Mes" })).toBeVisible();
    await page.getByRole("tab", { name: "Día" }).click();
    await expect(page.getByLabel("Día del período")).toBeVisible();
    await expect(page.getByText("No hay presupuestos diarios para este período")).toBeVisible();
    await page.getByRole("tab", { name: "Semana" }).click();
    await expect(page.getByLabel("Inicio del intervalo de la semana")).toBeVisible();
    await expect(page.getByLabel("Fin del intervalo de la semana")).toBeVisible();
    await expect(page.getByText("No hay presupuestos semanales para este período")).toBeVisible();
    await page.getByRole("tab", { name: "Mes" }).click();
    await expect(page.getByLabel("Mes del período")).toBeVisible();
    await expect(page.getByText("No hay presupuestos mensuales para este período")).toBeVisible();
  });

  test("reportes: 5 tabs, las 9 gráficas y cero recortes en desktop", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/reportes");
    await expect(page.getByText(/1\.300\.000/).first()).toBeVisible();
    await expect(page.getByText("Evolución mensual")).toBeVisible();
    await expect(page.getByText("Tasa de ahorro mensual")).toBeVisible();
    await expectChartsWithoutClipping(page);

    await page.getByRole("tab", { name: "Categorías" }).click();
    await expect(page.getByText("Desglose por Categoría")).toBeVisible();
    await expect(page.getByText(/Evolución mensual por categoría/)).toBeVisible();
    await expectChartsWithoutClipping(page);

    await page.getByRole("tab", { name: "Medio de Pago" }).click();
    await expect(page.getByText("Desglose por Medio de Pago (gastos)")).toBeVisible();
    await expect(page.getByText("Distribución de saldo por billetera")).toBeVisible();
    await expectChartsWithoutClipping(page);

    await page.getByRole("tab", { name: "Presupuestos" }).click();
    await expect(page.getByText("Presupuesto vs. gasto real")).toBeVisible();
    await expectChartsWithoutClipping(page);

    await page.getByRole("tab", { name: "Tendencia" }).click();
    await expect(page.getByText("Balance diario acumulado del mes")).toBeVisible();
    await expect(page.getByText("Gasto por día de la semana")).toBeVisible();
    await expectChartsWithoutClipping(page);
  });

  test("presupuestos: muestra gráfica Límite vs. gastado cuando hay presupuestos", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.route("**/api/presupuestos**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          budgets: [
            {
              id: "b1",
              categoryId: "11111111-1111-4111-8111-111111111111",
              categoryName: "Mercado",
              categoryColor: "emerald-500",
              limitAmount: 700000,
              spent: 600000,
              periodo: "mes",
              periodKey: "2026-08",
              alert80: true,
              alert100: true,
            },
          ],
        }),
      })
    );
    await page.goto("/dashboard/presupuestos");
    await expect(page.getByText("Límite vs. gastado")).toBeVisible();
    await expectChartsWithoutClipping(page);
  });

  test("switch de usuario y logout", async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
    await page.goto("/dashboard/transacciones");

    // Trigger del menú del avatar: el único botón con aria-haspopup="menu"
    // cuyo nombre es la inicial del usuario (el theme-toggle también es un
    // menú, pero su nombre está vacío — solo contiene un icono)
    const avatarTrigger = page
      .locator('header button[aria-haspopup="menu"]')
      .filter({ hasText: "D" });
    await avatarTrigger.click();
    await page.getByText("Otra Cuenta").click();
    // switchUser hace window.location.href = "/dashboard" (reload completo:
    // el toast se pierde en el reload, se valida el resultado por la URL)
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();

    // Cerrar sesión real
    await avatarTrigger.click();
    await page.getByRole("menuitem", { name: /cerrar sesión/i }).click();
    await expect(page).toHaveURL(/\/auth\/login/);
  });
});

test("billeteras: transferir entre billeteras", async ({ page }) => {
  await loginAs(page);
  await mockApi(page);
  await page.goto("/dashboard/billeteras");
  await page.getByRole("button", { name: "Transferir" }).click();
  await page.getByLabel("Monto").fill("50000");
  await page.getByLabel("Desde").click();
  await page.getByRole("option", { name: "Efectivo" }).click();
  await page.getByLabel("Hacia").click();
  await page.getByRole("option", { name: "Bancolombia" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Transferir" }).click();
  await expect(page.getByText("Transferencia registrada")).toBeVisible();
});

test("transacciones: las transferencias aparecen etiquetadas como Transferencia", async ({ page }) => {
  await loginAs(page);
  await mockApi(page);
  await page.goto("/dashboard/transacciones");
  const table = page.locator("table");
  await expect(table.getByText("Transferencia", { exact: true }).first()).toBeVisible();
  await expect(table.getByText("Efectivo").first()).toBeVisible();
  await expect(table.getByText("Bancolombia").first()).toBeVisible();
});

test("billeteras: la transferencia aparece en los movimientos de la billetera", async ({ page }) => {
  await loginAs(page);
  await mockApi(page);
  await page.goto("/dashboard/billeteras");
  await page.getByRole("button", { name: /Efectivo/ }).first().click();
  await expect(page.getByText("Transferencia").first()).toBeVisible();
  await expect(page.getByText("Bancolombia").first()).toBeVisible();
});

test("presupuestos: crear desde el diálogo", async ({ page }) => {
  await loginAs(page);
  await mockApi(page);
  await page.goto("/dashboard/presupuestos");
  await page.getByRole("button", { name: "Nuevo presupuesto" }).click();
  await page.getByText("Seleccionar categoría").click();
  await page.getByRole("option", { name: "Mercado" }).click();
  await page.getByLabel("Límite mensuales (COP)").fill("500000");
  await page.getByRole("button", { name: "Crear" }).click();
  await expect(page.getByText("Presupuesto creado")).toBeVisible();
});
