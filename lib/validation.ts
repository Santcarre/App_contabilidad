import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "./currency";

const supportedCurrencyCodes = SUPPORTED_CURRENCIES.map((c) => c.code);

export const transactionSchema = z.object({
  type: z.enum(["gasto", "ingreso"]),
  amountOriginal: z.number().positive().max(999_999_999).multipleOf(0.01),
  currencyOriginal: z.enum(["COP", "USD", "EUR"]),
  // categoryId es opcional: las transferencias y ajustes de saldo no tienen categoría.
  categoryId: z.string().uuid().optional(),
  sourceId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(500).optional(),
  recurringId: z.string().uuid().optional(),
});

export const transferSchema = z.object({
  amountOriginal: z.number().positive().max(999_999_999).multipleOf(0.01),
  currencyOriginal: z.enum(["COP", "USD", "EUR"]),
  fromSourceId: z.string().uuid(),
  toSourceId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(500).optional(),
});

export const categorySchema = z.object({
  name: z.string().min(1).max(50),
  type: z.enum(["gasto", "ingreso"]),
  icon: z.string().min(1),
  color: z.string().regex(/^[a-z]+-\d{3}$/),
  order: z.number().int().min(0).optional(),
});

export const sourceSchema = z.object({
  name: z.string().min(1).max(50),
  type: z.enum(["efectivo", "digital", "banco", "tarjeta"]),
  icon: z.string().min(1),
  color: z.string().regex(/^[a-z]+-\d{3}$/),
  initialBalance: z.number().multipleOf(0.01).optional(),
});

export const budgetSchema = z.object({
  categoryId: z.string().uuid(),
  limitAmount: z.number().positive().multipleOf(0.01),
  periodo: z.enum(["dia", "semana", "mes"]),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  alert80: z.boolean().default(true),
  alert100: z.boolean().default(true),
});

export const recurringSchema = z.object({
  type: z.enum(["gasto", "ingreso"]),
  amountOriginal: z.number().positive().max(999_999_999).multipleOf(0.01),
  currencyOriginal: z.enum(["COP", "USD", "EUR"]),
  categoryId: z.string().uuid(),
  sourceId: z.string().uuid(),
  frequency: z.enum(["mensual"]),
  dayOfMonth: z.number().int().min(1).max(28),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  active: z.boolean().default(true),
  note: z.string().max(200).optional().nullable(),
});

export const configSchema = z.object({
  currencyBase: z.enum(["COP", "USD", "EUR"]).default("COP"),
  theme: z.enum(["light", "dark", "system"]).default("system"),
  language: z.enum(["es", "en"]).default("es"),
  dateFormat: z.string().default("DD/MM/YYYY"),
  budgetStrictMode: z.boolean().default(false),
});

export type TransactionInput = z.infer<typeof transactionSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type SourceInput = z.infer<typeof sourceSchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;
export type RecurringInput = z.infer<typeof recurringSchema>;
export type ConfigInput = z.infer<typeof configSchema>;

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const debtSchema = z
  .object({
    direction: z.enum(["debo", "me_deben"]),
    counterparty: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200).optional().nullable(),
    principalOriginal: z.number().positive().max(999_999_999).multipleOf(0.01),
    currencyOriginal: z.string().refine((c) => supportedCurrencyCodes.includes(c), {
      message: "Moneda no soportada",
    }),
    interestRate: z.number().min(0).max(100).optional().nullable(),
    totalInstallments: z.number().int().min(1).max(600).optional().nullable(),
    startDate: isoDateSchema,
    dueDate: isoDateSchema.optional().nullable(),
    affectWallet: z.boolean().default(false),
    sourceId: z.string().uuid().optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
  })
  .refine((d) => !d.dueDate || d.dueDate >= d.startDate, {
    message: "La fecha de vencimiento debe ser igual o posterior a la fecha de inicio",
    path: ["dueDate"],
  })
  .refine((d) => !d.affectWallet || Boolean(d.sourceId), {
    message: "Selecciona un medio de pago cuando la deuda afecta una billetera",
    path: ["sourceId"],
  });

export const debtUpdateSchema = z
  .object({
    counterparty: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200).optional().nullable(),
    principalOriginal: z.number().positive().max(999_999_999).multipleOf(0.01),
    interestRate: z.number().min(0).max(100).optional().nullable(),
    totalInstallments: z.number().int().min(1).max(600).optional().nullable(),
    startDate: isoDateSchema,
    dueDate: isoDateSchema.optional().nullable(),
    status: z.enum(["activa", "pagada", "cancelada"]).optional(),
  })
  .refine((d) => !d.dueDate || d.dueDate >= d.startDate, {
    message: "La fecha de vencimiento debe ser igual o posterior a la fecha de inicio",
    path: ["dueDate"],
  });

export const debtPaymentSchema = z
  .object({
    debtId: z.string().uuid(),
    principalPortion: z.number().min(0).max(999_999_999).multipleOf(0.01),
    interestPortion: z.number().min(0).max(999_999_999).multipleOf(0.01).default(0),
    affectWallet: z.boolean().default(true),
    sourceId: z.string().uuid().optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    date: isoDateSchema,
    note: z.string().trim().max(300).optional().nullable(),
  })
  .refine((d) => d.principalPortion + d.interestPortion > 0, {
    message: "El abono debe ser mayor a 0",
    path: ["principalPortion"],
  })
  .refine((d) => !d.affectWallet || Boolean(d.sourceId), {
    message: "Selecciona un medio de pago para registrar el movimiento en billetera",
    path: ["sourceId"],
  });

export type DebtInput = z.infer<typeof debtSchema>;
export type DebtUpdateInput = z.infer<typeof debtUpdateSchema>;
export type DebtPaymentInput = z.infer<typeof debtPaymentSchema>;