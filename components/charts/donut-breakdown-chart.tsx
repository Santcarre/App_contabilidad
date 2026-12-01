"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatCompactCurrency, formatCurrency } from "@/lib/currency";
import { getColorValue } from "@/lib/color-map";
import type { BreakdownItem } from "@/lib/reports";
import { computeDonutRadii } from "./chart-helpers";
import { ChartLegend, ChartTooltipFrame, useChartContainer } from "./chart-primitives";

const MIN_LABEL_PERCENT = 0.06;

export function DonutBreakdownChart({
  data,
  currencyBase,
}: {
  data: BreakdownItem[];
  currencyBase: string;
}) {
  const { ref, width, tier } = useChartContainer();
  const isCompact = tier === "compact";
  const height = isCompact ? 240 : 290;
  const { innerRadius, outerRadius } = computeDonutRadii(width, height);
  const total = data.reduce((acc, item) => acc + item.total, 0);
  const centerLabel =
    isCompact || Math.abs(total) >= 1_000_000
      ? formatCompactCurrency(total, currencyBase)
      : formatCurrency(total, currencyBase);

  const legendItems = data.map((item) => ({
    id: item.id,
    label: item.name,
    color: getColorValue(item.color),
    detail: `${item.percentage}%`,
  }));

  return (
    <div ref={ref} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart margin={{ top: 16, right: 16, bottom: 16, left: 16 }}>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            paddingAngle={2}
            dataKey="total"
            nameKey="name"
            isAnimationActive={false}
            label={({ percent, x, y, textAnchor }) => {
              const p = percent ?? 0;
              if (p < MIN_LABEL_PERCENT) return null;
              return (
                <text
                  x={x}
                  y={y}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  className="fill-foreground text-[11px] font-medium"
                >
                  {`${Math.round(p * 100)}%`}
                </text>
              );
            }}
            labelLine={(props: any) => {
              if ((props.percent ?? 0) < MIN_LABEL_PERCENT) return <g />;
              const pts = props.points as Array<{ x: number; y: number }> | undefined;
              if (!pts || pts.length < 2) return <g />;
              return (
                <polyline
                  points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                  fill="none"
                  stroke="hsl(var(--muted-foreground))"
                  strokeWidth={1}
                />
              );
            }}
          >
            {data.map((item) => (
              <Cell key={item.id} fill={getColorValue(item.color)} />
            ))}
          </Pie>
          <text
            x="50%"
            y="47%"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-muted-foreground text-[10px]"
          >
            Total
          </text>
          <text
            x="50%"
            y="55%"
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-foreground font-mono text-xs font-semibold"
          >
            {centerLabel}
          </text>
          <Tooltip
            allowEscapeViewBox={{ x: false, y: false }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const item = payload[0].payload as BreakdownItem;
              return (
                <ChartTooltipFrame
                  title={item.name}
                  rows={[
                    {
                      label: "Total",
                      value: formatCurrency(item.total, currencyBase),
                      color: getColorValue(item.color),
                    },
                    { label: "Participación", value: `${item.percentage}%` },
                    { label: "Movimientos", value: String(item.count) },
                  ]}
                />
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <ChartLegend items={legendItems} />
    </div>
  );
}
