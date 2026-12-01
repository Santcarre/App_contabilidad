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
import type { WeekdaySpendingPoint } from "@/lib/reports";
import { getYAxisWidth } from "./chart-helpers";
import { CHART_MARGIN, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

const FULL_DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function WeekdaySpendingChart({
  data,
  currencyBase,
}: {
  data: WeekdaySpendingPoint[];
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = isCompact ? 250 : 290;
  const tickFontSize = isCompact ? 11 : 12;
  const maxTotal = Math.max(0, ...data.map((d) => d.total));

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={CHART_MARGIN}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis dataKey="label" type="category" tick={{ fontSize: tickFontSize }} />
          <YAxis
            width={getYAxisWidth(tier)}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => formatCompactCurrency(Number(v ?? 0), currencyBase)}
          />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as WeekdaySpendingPoint;
              const isPeak = point.total === maxTotal && maxTotal > 0;
              return (
                <ChartTooltipFrame
                  title={FULL_DAY_NAMES[point.dayIndex] ?? point.label}
                  rows={[
                    {
                      label: "Total gastado",
                      value: formatCurrency(point.total, currencyBase),
                      color: isPeak ? "#ef4444" : "#fca5a5",
                    },
                    { label: "Movimientos", value: String(point.count) },
                    { label: "Promedio", value: formatCurrency(point.average, currencyBase) },
                  ]}
                  footer={isPeak ? "Día con mayor gasto del mes" : undefined}
                />
              );
            }}
          />
          <Bar dataKey="total" name="Gastos" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((entry) => (
              <Cell
                key={entry.dayIndex}
                fill={entry.total === maxTotal && maxTotal > 0 ? "#ef4444" : "#f87171"}
                fillOpacity={entry.total === maxTotal && maxTotal > 0 ? 1 : 0.55}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
