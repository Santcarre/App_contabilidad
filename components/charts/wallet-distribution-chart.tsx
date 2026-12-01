"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import { getColorValue } from "@/lib/color-map";
import type { WalletBalanceItem } from "@/hooks/use-reports";
import { computeWalletShares, truncateLabel } from "./chart-helpers";
import { ChartTooltipFrame, useChartContainer } from "./chart-primitives";

export function WalletDistributionChart({
  wallets,
  currencyBase,
}: {
  wallets: WalletBalanceItem[];
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const sorted = [...wallets].sort((a, b) => b.balance - a.balance);
  const shares = computeWalletShares(sorted);
  const height = Math.max(180, sorted.length * 48 + 44);
  const yWidth = isCompact ? 88 : 130;
  const maxChars = isCompact ? 11 : 18;
  const tickFontSize = isCompact ? 11 : 12;

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          layout="vertical"
          data={sorted}
          margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis
            type="number"
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => formatCompactCurrency(Number(v ?? 0), currencyBase)}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={yWidth}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => truncateLabel(String(v ?? ""), maxChars)}
          />
          <ReferenceLine x={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeOpacity={0.7} />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const wallet = payload[0].payload as WalletBalanceItem;
              const share = shares[wallet.id];
              return (
                <ChartTooltipFrame
                  title={wallet.name}
                  rows={[
                    {
                      label: "Saldo actual",
                      value: formatCurrency(wallet.balance, currencyBase),
                      color: getColorValue(wallet.color),
                    },
                    { label: "Tipo", value: wallet.type },
                    {
                      label: "Participación",
                      value: share !== null ? `${share}%` : wallet.balance < 0 ? "Saldo negativo" : "0%",
                    },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="balance" name="Saldo" radius={[4, 4, 4, 4]} isAnimationActive={false}>
            {sorted.map((w) => (
              <Cell key={w.id} fill={getColorValue(w.color)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
