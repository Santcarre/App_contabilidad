"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import { getColorValue } from "@/lib/color-map";
import type { CategoryTrendData } from "@/lib/reports";
import { getBrushChartKey, getWindowSize, getWindowStartIndex, getYAxisWidth } from "./chart-helpers";
import { CHART_MARGIN, ChartLegend, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

export function CategoryTrendChart({
  data,
  currencyBase,
}: {
  data: CategoryTrendData;
  currencyBase: string;
}) {
  const { ref, tier } = useChartContainer();
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());

  const isCompact = tier === "compact";
  const height = isCompact ? 260 : 300;
  const tickFontSize = isCompact ? 11 : 12;
  const showBrush = data.points.length > getWindowSize(tier);

  const toggleSeries = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleSeries = data.series.filter((s) => !hiddenIds.has(s.id));
  const legendItems = data.series.map((s) => ({
    id: s.id,
    label: s.name,
    color: getColorValue(s.color),
  }));

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart key={getBrushChartKey(data.points.length, tier)} data={data.points} margin={CHART_MARGIN}>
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
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const sorted = [...payload]
                .filter((p) => Number(p.value ?? 0) > 0)
                .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0));
              const total = sorted.reduce((acc, p) => acc + Number(p.value ?? 0), 0);
              return (
                <ChartTooltipFrame
                  title={format(parseISO(`${String(label)}-01`), "MMMM yyyy", { locale: es })}
                  rows={sorted.map((entry) => ({
                    label: String(entry.name ?? ""),
                    value: formatCurrency(Number(entry.value ?? 0), currencyBase),
                    color: String(entry.color ?? "#64748b"),
                  }))}
                  footer={`Total: ${formatCurrency(total, currencyBase)}`}
                />
              );
            }}
          />
          {visibleSeries.map((s) => (
            <Bar
              key={s.id}
              dataKey={s.id}
              name={s.name}
              stackId="cat"
              fill={getColorValue(s.color)}
              isAnimationActive={false}
            />
          ))}
          {showBrush && (
            <Brush
              dataKey="month"
              height={32}
              travellerWidth={16}
              stroke="hsl(var(--border))"
              fill="hsl(var(--muted))"
              startIndex={getWindowStartIndex(data.points.length, tier)}
              endIndex={data.points.length - 1}
              traveller={({ x, y, width, height: h }: any) => (
                <rect x={x} y={y} width={width} height={h} fill="hsl(var(--primary))" rx={4} />
              )}
              tickFormatter={(m) => format(parseISO(`${String(m)}-01`), "MMM", { locale: es })}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
      <ChartLegend items={legendItems} hiddenIds={hiddenIds} onToggle={toggleSeries} />
    </div>
  );
}
