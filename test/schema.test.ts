import { describe, expect, it } from "vitest";
import { parseNetWorthData } from "../src/index.js";

describe("parseNetWorthData", () => {
  it("parses valid input and applies defaults", () => {
    const result = parseNetWorthData({
      version: 1
    });

    expect(result.baseCurrency).toBe("GBP");
    expect(result.accounts).toEqual([]);
    expect(result.updates).toEqual([]);
  });

  it("fails when an update references an unknown account", () => {
    expect(() =>
      parseNetWorthData({
        version: 1,
        accounts: [],
        updates: [
          {
            date: "2026-02-27",
            accountId: "missing_account",
            balance: 10
          }
        ]
      })
    ).toThrow(/Unknown accountId/);
  });

  it("fails when account ids are duplicated", () => {
    expect(() =>
      parseNetWorthData({
        version: 1,
        accounts: [
          { id: "cash", name: "Cash", normalSide: "asset", category: "cash" },
          { id: "cash", name: "Duplicate Cash", normalSide: "asset", category: "cash" }
        ],
        updates: []
      })
    ).toThrow(/Duplicate account id/);
  });

  it("fails when update currency does not match account currency", () => {
    expect(() =>
      parseNetWorthData({
        version: 1,
        accounts: [
          {
            id: "brokerage",
            name: "Brokerage",
            normalSide: "asset",
            category: "investments",
            currency: "GBP"
          }
        ],
        updates: [
          {
            date: "2026-02-27",
            accountId: "brokerage",
            balance: 2000,
            currency: "USD"
          }
        ]
      })
    ).toThrow(/does not match account currency/);
  });

  it("allows multiple updates for the same account and date", () => {
    const result = parseNetWorthData({
      version: 1,
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: [
        { date: "2026-02-27", accountId: "cash", balance: 100 },
        { date: "2026-02-27", accountId: "cash", balance: 150 }
      ]
    });

    expect(result.updates).toHaveLength(2);
  });
});
