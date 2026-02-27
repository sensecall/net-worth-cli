# BRIEF (v1) — Net Worth Tracker Core

## Goal
Implement a small, composable **TypeScript core library** that tracks net worth deterministically from **absolute account balance updates** stored in JSON.

This is the **core engine only** (schema + computation). No CLI, no UI, no file IO.

---

## Non-goals (v1)
Do **not** implement:
- transactions / deltas
- bank integrations / imports
- staleness / missing / coverage scoring
- forecasting
- persistence beyond “consumer passes JSON in/out”
- any interactive prompts or console output

---

## Key domain rules (must be implemented exactly)

### Accounts
- Each account has a fixed `normalSide: "asset" | "liability"`.
- `normalSide` never changes even if balances cross zero.

### Updates
- An update is ALWAYS the **absolute balance/value** of the account for that date.
- `balance` can be negative.
- Multiple updates for the same account + date are allowed.

### Signed balance contribution (critical)
For update balance `b`:

If `normalSide = "asset"`:
- assetContribution = `max(b, 0)`
- liabilityContribution = `max(-b, 0)` (overdraft)

If `normalSide = "liability"`:
- liabilityContribution = `max(b, 0)` (amount owed)
- assetContribution = `max(-b, 0)` (in credit)

Totals:
- `assetsTotal = sum(assetContribution)`
- `liabilitiesTotal = sum(liabilityContribution)`
- `netWorth = assetsTotal - liabilitiesTotal`

This must be covered by tests.

---

## Data model (schema-first)

Use Zod as the single source of truth.

### Required Zod schemas
- `IsoDateSchema` (YYYY-MM-DD)
- `AccountSchema`
- `UpdateSchema`
- `NetWorthDataSchema` where:
  - `version: 1`
  - `baseCurrency` defaults to `GBP`
  - `accounts: Account[]`
  - `updates: Update[]`

### Validation rules (v1)
- Account ids must be unique.
- Every update must reference an existing account.
- If an account has `currency` set, an update’s `currency` (if present) must match it.

Keep category flexible (string) in v1 (do not enforce an enum yet).

---

## Deterministic “latest update” selection (v1 behaviour)
Default computation uses the **latest update per account**:
- “latest” = greatest `date`
- if multiple share the same `date`, break ties deterministically:
  1) if `createdAt` present on both, pick latest `createdAt`
  2) else if `id` present on both, pick lexicographically greatest `id`
  3) else fall back to stable array order (last wins)

This rule must be covered by tests.

---

## Public API (exports)

### Must export
- Zod schemas:
  - `IsoDateSchema`, `CurrencyCodeSchema`, `AccountSchema`, `UpdateSchema`, `NetWorthDataSchema`
- Types:
  - `Account`, `Update`, `NetWorthData` inferred from Zod

### Must implement and export (core functions)
1) `parseNetWorthData(input: unknown): NetWorthData`
   - validates using `NetWorthDataSchema.parse`
   - throws ZodError on failure

2) `selectLatestUpdates(data: NetWorthData): Map<string, Update>`
   - returns latest update per accountId using deterministic rules above

3) `computePosition(data: NetWorthData): Position`
   - computes:
     - per-account latest balance (if exists)
     - per-account derived contributions (asset/liability)
     - totals: assetsTotal, liabilitiesTotal, netWorth
   - returns a structured object (see below)

### Position type (suggested)
```ts
export type PositionRow = {
  accountId: string;
  accountName: string;
  normalSide: "asset" | "liability";
  category: string;
  owner?: string;
  currency?: string;

  latest?: {
    date: string;
    balance: number;
    currency?: string;
  };

  contribution?: {
    asset: number;
    liability: number;
  };
};

export type Position = {
  asOf: "latest";
  totals: {
    assets: number;
    liabilities: number;
    netWorth: number;
  };
  rows: PositionRow[];
};

Notes:

- If an account has no latest update, latest and contribution should be omitted for that row.
- Totals should sum only rows that have contribution.

### File structure (suggested)
```
src/
  schema.ts
  compute.ts
  index.ts
test/
  schema.test.ts
  compute.test.ts
```

### Tests (minimum required)

1) Overdraft handling

- `asset` account with `balance = -50` contributes `liability = 50`, `asset = 0`

2) Liability in-credit handling

- `liability` account with `balance = -30` contributes `asset = 30`, `liability = 0`

3) Tie-breaker behaviour

- multiple updates same account + same date
- verify `createdAt` > `id` > array order is followed

4) Validation failure

- update referencing unknown account fails schema validation

Use Vitest (preferred) or Jest.

### Build constraints

- TypeScript strict mode
- No `any`
- Core must be pure (no fs, no console)
- Keep dependencies minimal (Zod + test runner)

### Definition of done
- All tests passing
- Public API exports match brief
- Computation matches domain rules exactly
- README and AGENTS remain consistent with implementation