# AGENTS

This repo is designed to work well with coding agents (Cursor, Codex CLI, Copilot Chat, etc.).  
The goal: keep the **core** small, deterministic, and easy to compose into CLIs/UIs without rewriting logic.

---

## Repo intent

Build a composable **net worth core library** that:
- stores data as plain JSON
- validates it with Zod
- computes net worth deterministically from **absolute balances** (not deltas)
- can be used by multiple adapters (CLI, web UI, scripts)

Agents should optimise for:
- correctness
- simple, explicit rules
- good TypeScript ergonomics
- testability

Avoid:
- hidden magic
- IO inside the core
- complicated domain assumptions

---

## Architecture rules

### Core package rules (strict)
- **No file IO** (`fs`, paths, env vars, process.cwd, etc.)
- **No console output** (return values only)
- **No time-based behaviour** (`Date.now()` in logic) except in helpers that are explicitly injected
- **Pure functions** where possible
- Deterministic output for deterministic input

### Adapter packages (allowed)
- Reading/writing JSON
- CLI interaction
- Web UI rendering
- Import/export pipelines

---

## Domain rules (do not break)

### Accounts
- Each account has a fixed `normalSide: "asset" | "liability"`
- `normalSide` is the intended economic nature and never changes

### Updates
- Updates are ALWAYS **absolute balances**, never deltas
- `balance` can be negative
- Multiple updates can exist for the same account and same date

### Signed balance handling (critical)
Net worth contribution is derived from both:
- account `normalSide`
- update `balance`

For update balance `b`:

If `normalSide = "asset"`:
- assetContribution = `max(b, 0)`
- liabilityContribution = `max(-b, 0)` (overdraft)

If `normalSide = "liability"`:
- liabilityContribution = `max(b, 0)` (amount owed)
- assetContribution = `max(-b, 0)` (in credit)

Totals:
- assetsTotal = sum(assetContribution)
- liabilitiesTotal = sum(liabilityContribution)
- netWorth = assetsTotal - liabilitiesTotal

This must be covered by unit tests.

---

## Data model and validation

- Zod schema is the source of truth for runtime validation.
- TypeScript types must be derived from Zod using `z.infer`.

Validation rules (v1):
- account ids must be unique
- every update must reference an existing account
- if account has `currency`, update currency (if present) must match

Do NOT add “stale/missing” flags or “coverage” complexity in v1.

---

## Computation behaviour (v1)

### Latest-value computation
Default computation uses the latest update per account:
- “latest” is the update with the greatest `date`
- if multiple updates share the same `date`, break ties deterministically:
  1) `createdAt` if present (latest wins)
  2) else stable ordering (e.g. lexical `id` if present, or array order)

Important:
- If an account has no updates, it should not silently affect totals.
  - Preferred behaviour: omit it from totals and surface it in breakdown output as “no latest value”.
  - However, the core should not introduce heavy reporting; just provide enough structure for an adapter to show it.

### Core outputs
Core functions should return:
- per-account latest update
- per-account contributions (asset/liability)
- totals (assets, liabilities, net worth)
- optional breakdowns (by category / owner) if data is present

---

## Suggested public API (do not overbuild)

Agents should implement minimal exports like:

- `parseNetWorthData(input: unknown): NetWorthData`  
  Validates with Zod and returns typed data (throws ZodError on failure).

- `selectLatestUpdates(data: NetWorthData): Map<AccountId, Update>`  
  Deterministically selects the “latest” update per account.

- `computePosition(data: NetWorthData): Position`  
  Computes contributions and totals from latest updates.

Keep function boundaries small and testable.

---

## Testing expectations

Minimum required unit tests:
- overdraft handling (asset account with negative balance becomes liability contribution)
- credit card in-credit handling (liability account with negative balance becomes asset contribution)
- tie-breaking when same account has multiple updates on the same date
- updates referencing unknown accounts fail validation

Use a lightweight test runner (Vitest or Jest). Prefer Vitest in TS repos unless already committed.

---

## Code style & hygiene

- TypeScript strict mode
- No `any`
- Export types from a single barrel if helpful (`src/index.ts`)
- Keep functions short and explicit
- Avoid unnecessary dependencies (Zod is already core)

---

## What *not* to do in v1

- No transaction/delta model
- No external integrations (bank feeds, APIs)
- No time-window staleness logic
- No forecasting
- No CLI prompts inside core
- No database requirement

---

## How to work on changes

When implementing:
1) Update Zod schema + inferred types first
2) Add/adjust unit tests for new behaviour
3) Implement pure computation functions
4) Only then build adapters (CLI/UI) separately

When refactoring:
- preserve backwards compatibility of the JSON shape for v1 unless explicitly version-bumped

---

## Definition of done (v1)

- Schema validates the dataset reliably
- Latest updates per account are selected deterministically
- Net worth totals computed correctly for:
  - assets, liabilities
  - overdrafts
  - credit balances on liabilities
- Tests cover the critical rules above
- No IO or UI concerns in the core