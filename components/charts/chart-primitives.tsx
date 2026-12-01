"use client";

import { useEffect, useRef, useState } from "react";
import { getChartTier, type ChartTier } from "./chart-helpers";

export const CHART_MARGIN = { top: 8, right: 12, left: 0, bottom: 4 };

export function useChartContainer() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const next = Math.round(entry.contentRect.width);
        if (next > 0) setWidth(next);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const tier: ChartTier = getChartTier(width);
  return { ref, width, tier };
}

export interface LegendItem {
  id: string;
  label: string;
  color: string;
  detail?: string;
}

export function ChartLegend({
  items,
  hiddenIds,
  onToggle,
}: {
  items: LegendItem[];
  hiddenIds?: Set<string>;
  onToggle?: (id: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
      {items.map((item) => {
        const hidden = hiddenIds?.has(item.id) ?? false;
        const content = (
          <>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
            <span className="truncate max-w-[140px] sm:max-w-[200px]">{item.label}</span>
            {item.detail && <span className="text-muted-foreground font-mono tabular-nums">{item.detail}</span>}
          </>
        );

        if (onToggle) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(item.id)}
              aria-pressed={!hidden}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-opacity hover:bg-muted ${
                hidden ? "opacity-40 line-through" : "opacity-100"
              }`}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={item.id} className="inline-flex items-center gap-1.5">
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function ChartTooltipFrame({
  title,
  rows,
  footer,
}: {
  title?: string;
  rows: Array<{ label: string; value: string; color?: string }>;
  footer?: string;
}) {
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      {title && <p className="mb-1.5 font-semibold capitalize">{title}</p>}
      <div className="space-y-1">
        {rows.map((row, idx) => (
          <div key={`${row.label}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {row.color && (
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
              )}
              {row.label}
            </span>
            <span className="font-mono font-medium tabular-nums">{row.value}</span>
          </div>
        ))}
      </div>
      {footer && <p className="mt-1.5 border-t pt-1 text-[11px] text-muted-foreground">{footer}</p>}
    </div>
  );
}
