"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest as request } from "@/lib/api-client";
import { localToday } from "@/hooks/use-billeteras";
import type {
  DebtDirection,
  DebtPaymentRecord,
  DebtSummary,
  DebtsOverview,
} from "@/lib/debts";
import type {
  DebtInput,
  DebtPaymentInput,
  DebtUpdateInput,
} from "@/lib/validation";

export interface EnrichedDebtPayment extends DebtPaymentRecord {
  debtCounterparty: string;
  debtDirection: DebtDirection;
  sourceName?: string;
  sourceIcon?: string;
  sourceColor?: string;
  amountBase: number;
}

export interface DebtsResponse {
  debts: DebtSummary[];
  payments: EnrichedDebtPayment[];
  summary: DebtsOverview;
  currencyBase: string;
  today: string;
}

export function invalidateDebtQueries(qc: {
  invalidateQueries: (opts: { queryKey: string[] }) => unknown;
}): void {
  qc.invalidateQueries({ queryKey: ["debts"] });
  qc.invalidateQueries({ queryKey: ["transactions"] });
  qc.invalidateQueries({ queryKey: ["billeteras"] });
  qc.invalidateQueries({ queryKey: ["reports"] });
}

export function useDebts() {
  const today = localToday();
  return useQuery({
    queryKey: ["debts", today],
    queryFn: async () => {
      const data = await request(`/api/deudas?today=${today}`);
      return data as DebtsResponse;
    },
  });
}

export function useCreateDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DebtInput) =>
      request("/api/deudas", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: (data) => {
      if (data?.queued) {
        toast.info(
          "Sin conexión: se guardó para sincronizar cuando vuelvas a estar en línea"
        );
        return;
      }
      toast.success("Deuda creada");
      invalidateDebtQueries(qc);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useUpdateDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DebtUpdateInput & { id: string }) =>
      request("/api/deudas", { method: "PUT", body: JSON.stringify(input) }),
    onSuccess: (data) => {
      if (data?.queued) {
        toast.info(
          "Sin conexión: se guardó para sincronizar cuando vuelvas a estar en línea"
        );
        return;
      }
      toast.success("Deuda actualizada");
      invalidateDebtQueries(qc);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteDebt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(`/api/deudas?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: (data) => {
      if (data?.queued) {
        toast.info(
          "Sin conexión: se guardó para sincronizar cuando vuelvas a estar en línea"
        );
        return;
      }
      toast.success("Deuda eliminada");
      invalidateDebtQueries(qc);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useCreateDebtPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DebtPaymentInput) =>
      request("/api/deudas/abonos", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: (data) => {
      if (data?.queued) {
        toast.info(
          "Sin conexión: se guardó para sincronizar cuando vuelvas a estar en línea"
        );
        return;
      }
      toast.success("Abono registrado");
      invalidateDebtQueries(qc);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}

export function useDeleteDebtPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(`/api/deudas/abonos?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    onSuccess: (data) => {
      if (data?.queued) {
        toast.info(
          "Sin conexión: se guardó para sincronizar cuando vuelvas a estar en línea"
        );
        return;
      }
      toast.success("Abono eliminado");
      invalidateDebtQueries(qc);
    },
    onError: (error: Error) => toast.error(error.message),
  });
}
