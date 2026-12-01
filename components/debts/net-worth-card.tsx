"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HandCoins, PiggyBank, Scale } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { NetWorthSummary } from "@/lib/debts";

export function NetWorthCard({
  netWorth,
  currencyBase,
  loading,
}: {
  netWorth?: NetWorthSummary;
  currencyBase: string;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Patrimonio neto</CardTitle>
          <Scale className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="h-8 w-40 animate-pulse rounded bg-muted" />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-12 animate-pulse rounded-lg bg-muted" />
            <div className="h-12 animate-pulse rounded-lg bg-muted" />
            <div className="h-12 animate-pulse rounded-lg bg-muted" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!netWorth) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Scale className="h-4 w-4 text-primary" />
            Patrimonio neto
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Billeteras + Por cobrar − Por pagar
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <Link
            href="/dashboard/billeteras"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <PiggyBank className="h-3.5 w-3.5" />
            Billeteras
          </Link>
          <Link
            href="/dashboard/deudas"
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <HandCoins className="h-3.5 w-3.5" />
            Deudas
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className={`text-2xl sm:text-3xl font-bold break-words ${
            netWorth.netWorth >= 0 ? "text-green-600" : "text-red-600"
          }`}
        >
          {formatCurrency(netWorth.netWorth, currencyBase)}
        </div>

        <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Billeteras</p>
            <p className="text-sm sm:text-base font-semibold mt-0.5 break-words">
              {formatCurrency(netWorth.walletsTotal, currencyBase)}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Por cobrar (+)</p>
            <p className="text-sm sm:text-base font-semibold text-green-600 mt-0.5 break-words">
              {formatCurrency(netWorth.receivableTotal, currencyBase)}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Por pagar (−)</p>
            <p className="text-sm sm:text-base font-semibold text-red-600 mt-0.5 break-words">
              {formatCurrency(netWorth.payableTotal, currencyBase)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
