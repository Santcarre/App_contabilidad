"use client";

import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import type { TrendPoint } from "@/lib/reports";
import { getBrushChartKey, getWindowSize, getWindowStartIndex, getYAxisWidth } from "./chart-helpers";
import { CHART_MARGIN, ChartLegend, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

const SERIES_META = [
  { key: "income", label: "Ingresos", color: "#22c55e" },
  { key: "expense", label: "Gastos", color: "#ef4444" },
  { key: "balance", label: "Balance", color: "#3b82f6" },
] as const;

export function MonthlyTrendChart({
  trend,
  currencyBase,
  visible,
}: {
  trend: TrendPoint[];
  currencyBase: string;
  visible: { income: boolean; expense: boolean; balance: boolean };
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = isCompact ? 260 : 300;
  const tickFontSize = isCompact ? 11 : 12;
  const windowSize = getWindowSize(tier);
  const showBrush = trend.length > windowSize;
  const hasNegativeBalance = visible.balance && trend.some((t) => t.balance < 0);

  const legendItems = SERIES_META.filter((s) => visible[s.key]).map((s) => ({
    id: s.key,
    label: s.label,
    color: s.color,
  }));

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart key={getBrushChartKey(trend.length, tier)} data={trend} margin={CHART_MARGIN}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis
            dataKey="month"
            type="category"
            minTickGap={isCompact ? 28 : 20}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(m) => format(parseISO(`${m}-01`), "MMM yy", { locale: es })}
          />
          <YAxis
            width={getYAxisWidth(tier)}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => formatCompactCurrency(Number(v ?? 0), currencyBase)}
          />
          {hasNegativeBalance && (
            <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeOpacity={0.6} />
          )}
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <ChartTooltipFrame
                  title={format(parseISO(`${String(label)}-01`), "MMMM yyyy", { locale: es })}
                  rows={payload.map((entry) => ({
                    label: String(entry.name ?? ""),
                    value: formatCurrency(Number(entry.value ?? 0), currencyBase),
                    color: String(entry.color ?? "#64748b"),
                  }))}
                />
              );
            }}
          />
          {visible.income && (
            <Bar dataKey="income" fill="#22c55e" name="Ingresos" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          )}
          {visible.expense && (
            <Bar dataKey="expense" fill="#ef4444" name="Gastos" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          )}
          {visible.balance && (
            <Bar dataKey="balance" fill="#3b82f6" name="Balance" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          )}
          {showBrush && (
            <Brush
              dataKey="month"
              height={32}
              travellerWidth={16}
              stroke="hsl(var(--border))"
              fill="hsl(var(--muted))"
              startIndex={getWindowStartIndex(trend.length, tier)}
              endIndex={trend.length - 1}
              traveller={({ x, y, width, height: h }: any) => (
                <rect x={x} y={y} width={width} height={h} fill="hsl(var(--primary))" rx={4} />
              )}
              tickFormatter={(m) => format(parseISO(`${String(m)}-01`), "MMM", { locale: es })}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
      <ChartLegend items={legendItems} />
    </div>
  );
}
