import { z } from "zod";

/**
 * Net Worth Tracker — Zod Schema (v1)
 *
 * Core principles:
 * - Accounts have a fixed `normalSide` ("asset" or "liability")
 * - Updates store the signed statement balance/value (`balance` can be negative)
 * - “Current value” is derived from latest update per account (or “as-of” later)
 */

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected ISO date YYYY-MM-DD");

export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Expected ISO 4217 currency code (e.g. GBP)");

export const IdSchema = z
  .string()
  .min(1, "Required")
  .max(100, "Too long")
  .regex(/^[a-z0-9][a-z0-9_-]*$/i, "Use letters/numbers/_/- only");

export const AccountCategorySchema = z
  .string()
  .min(1, "Required")
  .max(50, "Too long")
  // keep it flexible; you can tighten to an enum later once you settle taxonomy
  .regex(/^[a-z][a-z0-9_-]*$/i, "Use letters/numbers/_/- only");

export const AccountSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(200),

  /**
   * `normalSide` is the intended economic nature of the account.
   * - asset: current account, savings, ISA, SIPP, property, etc
   * - liability: credit card, mortgage, loan, etc
   *
   * Even if a balance crosses zero (overdraft / card in credit), this stays fixed.
   */
  normalSide: z.enum(["asset", "liability"]),

  category: AccountCategorySchema,

  // Optional but useful now; can become required later if you want multi-currency
  currency: CurrencyCodeSchema.optional(),

  // Optional ownership split (e.g. "dan", "partner", "joint") — leave open-ended
  owner: IdSchema.optional(),

  // Freeform metadata (provider, notes, etc)
  meta: z.record(z.string(), z.unknown()).optional(),

  // Optional: allow disabling an account without deleting history
  isArchived: z.boolean().optional(),
});

export const UpdateSchema = z.object({
  id: IdSchema.optional(), // optional; can be generated

  date: IsoDateSchema,
  accountId: IdSchema,

  /**
   * Signed statement balance/value:
   * - For normalSide=asset (e.g. current account): negative means overdraft
   * - For normalSide=liability (e.g. credit card): negative means in-credit
   */
  balance: z.number().finite(),

  currency: CurrencyCodeSchema.optional(),

  // Optional traceability
  source: z.string().max(200).optional(), // e.g. "manual", "statement", "api"
  note: z.string().max(500).optional(),

  // Optional timestamp if you want stable tie-breaks for same-day multiple updates
  createdAt: z.string().datetime().optional(),
});

export const NetWorthDataSchema = z
  .object({
    version: z.literal(1),
    baseCurrency: CurrencyCodeSchema.default("GBP"),

    accounts: z.array(AccountSchema).default([]),
    updates: z.array(UpdateSchema).default([]),
  })
  .superRefine((data, ctx) => {
    // Ensure account ids are unique
    const seenAccounts = new Set<string>();
    for (const a of data.accounts) {
      if (seenAccounts.has(a.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accounts"],
          message: `Duplicate account id: ${a.id}`,
        });
      }
      seenAccounts.add(a.id);
    }

    // Ensure every update references an existing account (by id)
    const accountIds = new Set(data.accounts.map((a) => a.id));
    data.updates.forEach((u, i) => {
      if (!accountIds.has(u.accountId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["updates", i, "accountId"],
          message: `Unknown accountId "${u.accountId}" (no matching account)`,
        });
      }
    });

    // Optional: if update has currency, ensure it matches account currency when set
    const accountCurrency = new Map(
      data.accounts
        .filter((a) => a.currency)
        .map((a) => [a.id, a.currency!] as const),
    );
    data.updates.forEach((u, i) => {
      const accCur = accountCurrency.get(u.accountId);
      if (accCur && u.currency && u.currency !== accCur) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["updates", i, "currency"],
          message: `Currency ${u.currency} does not match account currency ${accCur}`,
        });
      }
    });
  });

export type Account = z.infer<typeof AccountSchema>;
export type Update = z.infer<typeof UpdateSchema>;
export type NetWorthData = z.infer<typeof NetWorthDataSchema>;