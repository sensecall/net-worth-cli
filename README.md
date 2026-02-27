# Net Worth Tracker (core)

A small, composable core library for tracking net worth from **absolute account balances** over time.

It’s designed to be used as:
- a shared engine behind a **CLI** (interactive or one-shot),
- a **web UI** (charts, dashboards),
- or any other tool that needs a clean, deterministic net worth model.

This repository focuses on the **core data model + computation**. Presentation and storage adapters (CLI, web, file IO) are kept separate.

---

## What this is (and isn’t)

### ✅ This is
- A **deterministic ledger of “balance updates”** (not transactions).
- A **schema-validated JSON model** (Zod) that is easy to store, sync, and inspect.
- A small set of **pure functions** that compute:
  - latest values per account
  - totals (assets, liabilities, net worth)
  - breakdowns (by category / owner) if you choose to use those fields

### ❌ This isn’t
- A banking aggregator.
- A transaction engine.
- A forecasting tool.
- A spreadsheet replacement (though it can power one).

---

## Core idea

You define a set of accounts (assets and liabilities). Then you append “updates” that represent the **absolute balance/value** of an account at a given date.

The library computes net worth by taking the **latest update per account** (or “as-of” a date later on, if/when you add that feature).

This supports:
- **incremental updates** (update only what you know today)
- **whole snapshots** (update everything on the same date)
- a deterministic net worth figure without needing every account updated every time

---

## Architecture

This project is intentionally split into layers:

### 1) Core library (this package)
- **No file system assumptions**
- **No CLI printing**
- **No UI**
- **No opinionated storage**
- Exposes:
  - Zod schema + TypeScript types
  - pure computations

### 2) Adapters (separate packages / apps)
Examples you might build on top:
- `networth-cli` — reads/writes a JSON file and calls the core functions
- `networth-web` — visualises net worth over time
- `networth-importers` — scripts to convert CSV exports into updates

Keeping these separate prevents UI decisions or IO choices from contaminating the core model.

---

## Data model overview

There are two main entities:

### Accounts
An account is anything that contributes to your net worth:
- current account, savings, ISA, SIPP, GIA
- house value, BTL value
- mortgage, loan, credit card, overdraft

Each account has a stable `id` and a fixed `normalSide`:

- `normalSide: "asset"` for things that are normally assets (cash, investments)
- `normalSide: "liability"` for things that are normally liabilities (credit cards, mortgages)

`normalSide` never changes — even if the balance crosses zero.

### Updates
An update is a point-in-time statement of the account’s absolute balance/value:

- updates are **not deltas**
- updates are appended over time (audit-friendly)

Each update contains:
- `date` (YYYY-MM-DD)
- `accountId`
- `balance` (signed number)

---

## Signed balances: overdrafts and “in-credit” cards

Balances are stored **as you’d see them on a statement**, including sign.

This is important because some accounts can cross zero:

- A current account can go overdrawn.
- A credit card can occasionally have a credit balance.

To handle this deterministically, the model uses **two pieces of information**:
1. the account’s fixed `normalSide`
2. the update’s signed `balance`

### Examples

#### Current account (`normalSide = asset`)
- `balance: 1250.00` → you have £1,250 (asset)
- `balance: -50.00` → you’re £50 overdrawn (liability)

#### Credit card (`normalSide = liability`)
- `balance: 800.00` → you owe £800 (liability)
- `balance: -30.00` → you’re £30 in credit (asset)

### Deterministic contribution rule

For any account update balance `b`:

- If `normalSide = "asset"`:
  - asset contribution = `max(b, 0)`
  - liability contribution = `max(-b, 0)`
- If `normalSide = "liability"`:
  - liability contribution = `max(b, 0)`
  - asset contribution = `max(-b, 0)`

Net worth is always computed as:

```
assetsTotal - liabilitiesTotal
```

This avoids “negative number footguns” while still letting you store statement-accurate balances.

---

## Typical usage

### 1) Define accounts

You start with a JSON dataset containing accounts:

```json
{
  "version": 1,
  "baseCurrency": "GBP",
  "accounts": [
    { "id": "hsbc_current", "name": "HSBC Current", "normalSide": "asset", "category": "cash" },
    { "id": "amex_gold", "name": "Amex Gold", "normalSide": "liability", "category": "credit_card" }
  ],
  "updates": []
}
```

### 2) Append updates over time

Add updates whenever you have the balances:

```json
{
  "date": "2026-02-27",
  "accountId": "hsbc_current",
  "balance": -45.12,
  "source": "manual"
}
```

```json
{
  "date": "2026-02-27",
  "accountId": "amex_gold",
  "balance": 812.77,
  "source": "statement"
}
```

### 3) Compute current net worth

A CLI or UI calls the core logic to:
- Validate data
- Compute the latest balance per account
- Compute totals and breakdowns

---

## “Incremental” vs “Whole Snapshot” Updates

- A *whole snapshot* is simply many updates on the same date.
- An *incremental update* is a subset of accounts updated on a date.
- There is no special mode switch—both patterns are supported.
- In both cases, the engine:
  - Takes the latest update per account
  - Computes totals deterministically

---

## Validation

The dataset is validated with Zod to ensure:
- **Account IDs are unique**
- **Updates reference an existing account**
- **An optional currency on an update matches the account’s currency if set**

This keeps your dataset robust as it grows.

---

## Public API

```ts
import {
  parseNetWorthData,
  selectLatestUpdates,
  computePosition,
  NetWorthDataSchema,
  AccountSchema,
  UpdateSchema
} from "net-worth-core";
```

### Functions

- `parseNetWorthData(input: unknown): NetWorthData`
  - Validates input with Zod and returns typed data.
- `selectLatestUpdates(data: NetWorthData): Map<string, Update>`
  - Selects one deterministic latest update per account.
- `computePosition(data: NetWorthData): Position`
  - Computes per-account rows, totals, and optional breakdowns by category and owner.

### Tie-break rules for latest updates

For updates of the same account on the same `date`:
1. latest `createdAt` wins (only when present on both)
2. otherwise lexicographically greatest `id` wins (only when present on both)
3. otherwise stable array order (last wins)

---

## Development

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm build
```

### Project structure

```text
src/
  schema.ts
  parse.ts
  compute.ts
  index.ts
test/
  schema.test.ts
  compute.test.ts
```

---

## Intended Roadmap

This core intentionally starts small. Likely follow-ons include:
- “As-of date” computation (latest update on or before a date)
- Diffs between dates (drivers of change)
- Optional imports (CSV → updates) as an adapter layer

---

## Licence

TBD
