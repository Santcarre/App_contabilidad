import { test, expect } from "@playwright/test";
import { loginAs, mockApi } from "./helpers";

test.describe("Módulo de Deudas y Abonos-Deuda", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page);
    await mockApi(page);
  });

  test("muestra KPIs, pestañas Por pagar, Por cobrar y subsección Abonos-Deuda", async ({ page }) => {
    await page.goto("/dashboard/deudas");

    await expect(page.getByRole("heading", { name: "Deudas", exact: true })).toBeVisible();
    await expect(page.getByText(/900\.000/).first()).toBeVisible();
    await expect(page.getByText(/400\.000/).first()).toBeVisible();
    await expect(page.getByText("Bancolombia")).toBeVisible();
    await expect(page.getByText("Préstamo moto")).toBeVisible();
    await expect(page.getByText("Cuotas: 1 / 10")).toBeVisible();

    await page.getByRole("tab", { name: "Por cobrar" }).click();
    await expect(page.getByText("María López")).toBeVisible();
    await expect(page.getByText("Préstamo viaje")).toBeVisible();

    await page.getByRole("tab", { name: "Abonos-Deuda" }).click();
    await expect(page.getByText("Cuota 1").first()).toBeVisible();
    await expect(page.getByText("Pago realizado").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Exportar CSV/ })).toBeEnabled();
  });

  test("crea una nueva deuda desde el diálogo y muestra toast", async ({ page }) => {
    let postedBody: Record<string, unknown> | null = null;
    page.on("request", (req) => {
      if (req.url().includes("/api/deudas") && !req.url().includes("/abonos") && req.method() === "POST") {
        postedBody = req.postDataJSON();
      }
    });

    await page.goto("/dashboard/deudas");
    await page.getByRole("button", { name: /Nueva deuda/ }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Nueva deuda" })).toBeVisible();

    await dialog.getByLabel(/Acreedor/).fill("Banco Caja Social");
    await dialog.getByLabel(/Concepto/).fill("Crédito estudio");
    await dialog.getByLabel("Capital inicial").fill("500000");
    await dialog.getByLabel(/Tasa mensual/).fill("1.5");
    await dialog.getByLabel(/Cuotas totales/).fill("6");
    await dialog.getByRole("button", { name: "Crear deuda" }).click();

    await expect(page.getByText("Deuda creada")).toBeVisible();
    expect(postedBody).toMatchObject({
      direction: "debo",
      counterparty: "Banco Caja Social",
      description: "Crédito estudio",
      principalOriginal: 500000,
      interestRate: 1.5,
      totalInstallments: 6,
      affectWallet: false,
    });
  });

  test("registra un abono con capital e interés sugerido", async ({ page }) => {
    let postedPayment: Record<string, unknown> | null = null;
    page.on("request", (req) => {
      if (req.url().includes("/api/deudas/abonos") && req.method() === "POST") {
        postedPayment = req.postDataJSON();
      }
    });

    await page.goto("/dashboard/deudas");
    await page.getByRole("button", { name: "Abonar", exact: true }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Registrar abono" })).toBeVisible();
    // Prellenado con suggestPaymentBreakdown: 900.000 / 9 cuotas = 100.000 capital, 2% de 900.000 = 18.000 interés
    await expect(dialog.getByLabel("Abono a capital")).toHaveValue("100.000");
    await expect(dialog.getByLabel("Interés")).toHaveValue("18.000");

    await dialog.getByLabel(/Nota/).fill("Cuota 2");
    await dialog.getByRole("button", { name: "Guardar abono" }).click();

    await expect(page.getByText("Abono registrado")).toBeVisible();
    expect(postedPayment).toMatchObject({
      debtId: "33333333-3333-4333-8333-333333333301",
      principalPortion: 100000,
      interestPortion: 18000,
      affectWallet: true,
      note: "Cuota 2",
    });
  });

  test("abre detalle de deuda y elimina un abono tras confirmar", async ({ page }) => {
    await page.goto("/dashboard/deudas");
    await page.getByRole("button", { name: "Detalle" }).first().click();

    const detailDialog = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Bancolombia" }) });
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog.getByText(/Cuota 1/)).toBeVisible();

    await detailDialog.getByRole("button", { name: "Eliminar abono" }).first().click();
    const confirmDialog = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Eliminar abono" }) });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole("button", { name: "Confirmar eliminación" }).click();
    await expect(page.getByText("Abono eliminado")).toBeVisible();
  });

  test("muestra aviso preciso al intentar eliminar una deuda con abonos registrados", async ({ page }) => {
    await page.goto("/dashboard/deudas");
    await page.getByRole("button", { name: "Eliminar deuda Bancolombia" }).click();

    const dialog = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Eliminar deuda" }) });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Elimina primero sus abonos/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Editar deuda" })).toBeVisible();
  });

  test("muestra tarjeta Patrimonio neto en Inicio y Reportes", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText("Patrimonio neto")).toBeVisible();
    await expect(page.getByText(/2\.600\.000/).first()).toBeVisible();

    await page.goto("/dashboard/reportes");
    await expect(page.getByText("Patrimonio neto")).toBeVisible();
    await expect(page.getByText(/2\.600\.000/).first()).toBeVisible();
  });
});
