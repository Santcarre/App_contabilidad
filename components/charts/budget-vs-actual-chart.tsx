"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import type { BudgetVsActualItem } from "@/lib/reports";
import { truncateLabel } from "./chart-helpers";
import { ChartLegend, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

const STATUS_COLORS: Record<BudgetVsActualItem["status"], string> = {
  ok: "#22c55e",
  warning: "#f59e0b",
  exceeded: "#ef4444",
};

const LEGEND_ITEMS = [
  { id: "limit", label: "Límite", color: "#94a3b8" },
  { id: "ok", label: "En meta (<80%)", color: "#22c55e" },
  { id: "warning", label: "Alerta (≥80%)", color: "#f59e0b" },
  { id: "exceeded", label: "Excedido (≥100%)", color: "#ef4444" },
];

export function BudgetVsActualChart({
  data,
  currencyBase,
}: {
  data: BudgetVsActualItem[];
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = Math.max(200, data.length * 56 + 44);
  const yWidth = isCompact ? 88 : 130;
  const maxChars = isCompact ? 11 : 18;
  const tickFontSize = isCompact ? 11 : 12;

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          layout="vertical"
          data={data}
          margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
          barGap={4}
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis
            type="number"
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => formatCompactCurrency(Number(v ?? 0), currencyBase)}
          />
          <YAxis
            type="category"
            dataKey="categoryName"
            width={yWidth}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => truncateLabel(String(v ?? ""), maxChars)}
          />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const item = payload[0].payload as BudgetVsActualItem;
              return (
                <ChartTooltipFrame
                  title={item.categoryName}
                  rows={[
                    { label: "Límite", value: formatCurrency(item.limit, currencyBase), color: "#94a3b8" },
                    {
                      label: "Gastado",
                      value: formatCurrency(item.spent, currencyBase),
                      color: STATUS_COLORS[item.status],
                    },
                    {
                      label: item.remaining >= 0 ? "Disponible" : "Excedido",
                      value: formatCurrency(Math.abs(item.remaining), currencyBase),
                    },
                    { label: "Uso", value: `${item.percentage}%` },
                  ]}
                />
              );
            }}
          />
          <Bar dataKey="limit" name="Límite" fill="#94a3b8" fillOpacity={0.45} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          <Bar dataKey="spent" name="Gastado" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {data.map((item) => (
              <Cell key={item.id} fill={STATUS_COLORS[item.status]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ChartLegend items={LEGEND_ITEMS} />
    </div>
  );
}
