"use client";

import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import type { DailyPoint } from "@/lib/reports";
import { getYAxisWidth } from "./chart-helpers";
import { CHART_MARGIN, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

export function DailyBalanceChart({
  data,
  currencyBase,
}: {
  data: DailyPoint[];
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = isCompact ? 250 : 300;
  const tickFontSize = isCompact ? 11 : 12;

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
          <XAxis
            dataKey="date"
            type="category"
            minTickGap={isCompact ? 28 : 16}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => format(parseISO(String(v)), "dd")}
          />
          <YAxis
            width={getYAxisWidth(tier)}
            tick={{ fontSize: tickFontSize }}
            tickFormatter={(v) => formatCompactCurrency(Number(v ?? 0), currencyBase)}
          />
          <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="3 3" strokeOpacity={0.6} />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const val = Number(payload[0].value ?? 0);
              return (
                <ChartTooltipFrame
                  title={format(parseISO(String(label)), "dd MMM yyyy", { locale: es })}
                  rows={[
                    {
                      label: "Balance acumulado",
                      value: formatCurrency(val, currencyBase),
                      color: "#3b82f6",
                    },
                  ]}
                />
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="balance"
            stroke="#3b82f6"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#colorBalance)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
