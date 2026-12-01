"use client";

import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/currency";
import type { SavingsRatePoint } from "@/lib/reports";
import { getBrushChartKey, getWindowSize, getWindowStartIndex } from "./chart-helpers";
import { CHART_MARGIN, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

export function SavingsRateChart({
  data,
  currencyBase,
}: {
  data: SavingsRatePoint[];
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = isCompact ? 240 : 280;
  const tickFontSize = isCompact ? 11 : 12;
  const showBrush = data.length > getWindowSize(tier);

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart key={getBrushChartKey(data.length, tier)} data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id="colorSavingsRate" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis
            dataKey="month"
            type="category"
            minTickGap={isCompact ? 28 : 20}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(m) => format(parseISO(`${m}-01`), "MMM yy", { locale: es })}
          />
          <YAxis width={48} tick={{ fontSize: tickFontSize }} tickFormatter={(v) => `${v}%`} />
          <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeOpacity={0.7} />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0].payload as SavingsRatePoint;
              return (
                <ChartTooltipFrame
                  title={format(parseISO(`${point.month}-01`), "MMMM yyyy", { locale: es })}
                  rows={[
                    {
                      label: "Tasa de ahorro",
                      value: point.savingsRate === null ? "Sin ingresos" : `${point.savingsRate}%`,
                      color: point.savingsRate !== null && point.savingsRate < 0 ? "#ef4444" : "#10b981",
                    },
                    { label: "Ahorrado", value: formatCurrency(point.saved, currencyBase) },
                    { label: "Ingresos", value: formatCurrency(point.income, currencyBase), color: "#22c55e" },
                    { label: "Gastos", value: formatCurrency(point.expense, currencyBase), color: "#ef4444" },
                  ]}
                />
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="savingsRate"
            stroke="#10b981"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#colorSavingsRate)"
            connectNulls={false}
            isAnimationActive={false}
          />
          {showBrush && (
            <Brush
              dataKey="month"
              height={32}
              travellerWidth={16}
              stroke="hsl(var(--border))"
              fill="hsl(var(--muted))"
              startIndex={getWindowStartIndex(data.length, tier)}
              endIndex={data.length - 1}
              traveller={({ x, y, width, height: h }: any) => (
                <rect x={x} y={y} width={width} height={h} fill="hsl(var(--primary))" rx={4} />
              )}
              tickFormatter={(m) => format(parseISO(`${String(m)}-01`), "MMM", { locale: es })}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
