import { z } from "zod";

const IdSchema = z
  .string()
  .min(1, "Required")
  .max(100, "Too long")
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/, "Use letters/numbers/_/- only");

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected ISO date YYYY-MM-DD");

export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Expected ISO 4217 currency code (e.g. GBP)");

export const AccountSchema = z.object({
  id: IdSchema,
  name: z.string().min(1, "Required").max(200, "Too long"),
  normalSide: z.enum(["asset", "liability"]),
  category: z.string().min(1, "Required").max(100, "Too long"),
  currency: CurrencyCodeSchema.optional(),
  owner: IdSchema.optional()
});

export const UpdateSchema = z.object({
  id: IdSchema.optional(),
  date: IsoDateSchema,
  accountId: IdSchema,
  balance: z.number().finite(),
  currency: CurrencyCodeSchema.optional(),
  source: z.string().max(200, "Too long").optional(),
  note: z.string().max(500, "Too long").optional(),
  createdAt: z.string().datetime().optional()
});

export const NetWorthDataSchema = z
  .object({
    version: z.literal(1),
    baseCurrency: CurrencyCodeSchema.default("GBP"),
    accounts: z.array(AccountSchema).default([]),
    updates: z.array(UpdateSchema).default([])
  })
  .superRefine((data, ctx) => {
    const accountIdToIndex = new Map<string, number>();

    for (const [index, account] of data.accounts.entries()) {
      const firstIndex = accountIdToIndex.get(account.id);
      if (firstIndex !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accounts", index, "id"],
          message: `Duplicate account id "${account.id}" first seen at index ${firstIndex}`
        });
        continue;
      }
      accountIdToIndex.set(account.id, index);
    }

    const accountById = new Map(data.accounts.map((account) => [account.id, account]));

    for (const [index, update] of data.updates.entries()) {
      const account = accountById.get(update.accountId);

      if (account === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["updates", index, "accountId"],
          message: `Unknown accountId "${update.accountId}" (no matching account)`
        });
        continue;
      }

      if (
        account.currency !== undefined &&
        update.currency !== undefined &&
        account.currency !== update.currency
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["updates", index, "currency"],
          message: `Currency "${update.currency}" does not match account currency "${account.currency}"`
        });
      }
    }
  });

export type Account = z.infer<typeof AccountSchema>;
export type Update = z.infer<typeof UpdateSchema>;
export type NetWorthData = z.infer<typeof NetWorthDataSchema>;
