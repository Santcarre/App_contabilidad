import { describe, expect, it } from "vitest";
import {
  computeDonutRadii,
  computeWalletShares,
  getBrushChartKey,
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

describe("getBrushChartKey", () => {
  it("cambia la clave cuando un dataset de 7-12 meses cruza entre compact (con Brush) y medium/wide (sin Brush)", () => {
    expect(getBrushChartKey(10, "compact")).toBe("brush");
    expect(getBrushChartKey(10, "medium")).toBe("full");
    expect(getBrushChartKey(10, "wide")).toBe("full");
    expect(getBrushChartKey(15, "wide")).toBe("brush");
    expect(getBrushChartKey(4, "compact")).toBe("full");
  });
});
