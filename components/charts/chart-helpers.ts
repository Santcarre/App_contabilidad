import { round2 } from "@/lib/reports";

export type ChartTier = "compact" | "medium" | "wide";

export function getChartTier(width: number): ChartTier {
  if (!Number.isFinite(width) || width < 420) return "compact";
  if (width < 720) return "medium";
  return "wide";
}

export function getYAxisWidth(tier: ChartTier): number {
  return tier === "compact" ? 56 : 72;
}

export function getWindowSize(tier: ChartTier): number {
  return tier === "compact" ? 6 : 12;
}

export function getWindowStartIndex(length: number, tier: ChartTier): number {
  const windowSize = getWindowSize(tier);
  return Math.max(0, length - windowSize);
}

export function getBrushChartKey(length: number, tier: ChartTier): "brush" | "full" {
  return length > getWindowSize(tier) ? "brush" : "full";
}

export function truncateLabel(text: string, maxChars: number): string {
  if (maxChars <= 1 || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

export function computeDonutRadii(width: number, height: number): { innerRadius: number; outerRadius: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { innerRadius: 34, outerRadius: 56 };
  }
  const available = Math.min(width - 130, height - 80) / 2;
  const outerRadius = Math.round(Math.max(48, Math.min(96, available)));
  const innerRadius = Math.max(30, Math.round(outerRadius * 0.62));
  return { innerRadius, outerRadius };
}

export function computeWalletShares(
  wallets: Array<{ id: string; balance: number }>
): Record<string, number | null> {
  const positiveTotal = wallets.reduce((acc, w) => (w.balance > 0 ? acc + w.balance : acc), 0);
  const result: Record<string, number | null> = {};
  for (const w of wallets) {
    if (w.balance > 0 && positiveTotal > 0) {
      result[w.id] = round2((w.balance / positiveTotal) * 100);
    } else {
      result[w.id] = null;
    }
  }
  return result;
}
