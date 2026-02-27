import { describe, expect, it } from "vitest";
import {
  computePosition,
  selectLatestUpdates,
  type NetWorthData
} from "../src/index.js";

function baseData(overrides: Partial<NetWorthData> = {}): NetWorthData {
  return {
    version: 1,
    baseCurrency: "GBP",
    accounts: [],
    updates: [],
    ...overrides
  };
}

describe("selectLatestUpdates", () => {
  it("uses createdAt tie-break before id and array order for same date", () => {
    const data = baseData({
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: [
        {
          id: "a",
          date: "2026-02-27",
          createdAt: "2026-02-27T12:00:00.000Z",
          accountId: "cash",
          balance: 100
        },
        {
          id: "z",
          date: "2026-02-27",
          createdAt: "2026-02-27T11:00:00.000Z",
          accountId: "cash",
          balance: 250
        }
      ]
    });

    const latest = selectLatestUpdates(data).get("cash");
    expect(latest?.balance).toBe(100);
    expect(latest?.createdAt).toBe("2026-02-27T12:00:00.000Z");
  });

  it("uses id tie-break when createdAt is not present on both", () => {
    const data = baseData({
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: [
        {
          id: "z",
          date: "2026-02-27",
          accountId: "cash",
          balance: 100
        },
        {
          id: "a",
          date: "2026-02-27",
          accountId: "cash",
          balance: 250
        }
      ]
    });

    const latest = selectLatestUpdates(data).get("cash");
    expect(latest?.id).toBe("z");
    expect(latest?.balance).toBe(100);
  });

  it("falls back to stable array order when createdAt and id are unavailable", () => {
    const data = baseData({
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: [
        {
          date: "2026-02-27",
          accountId: "cash",
          balance: 10
        },
        {
          date: "2026-02-27",
          accountId: "cash",
          balance: 20
        }
      ]
    });

    const latest = selectLatestUpdates(data).get("cash");
    expect(latest?.balance).toBe(20);
  });
});

describe("computePosition", () => {
  it("handles overdrafts for asset accounts as liability contributions", () => {
    const data = baseData({
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: [{ date: "2026-02-27", accountId: "cash", balance: -50 }]
    });

    const position = computePosition(data);
    expect(position.totals).toEqual({
      assets: 0,
      liabilities: 50,
      netWorth: -50
    });
    expect(position.rows[0]?.contribution).toEqual({
      asset: 0,
      liability: 50
    });
  });

  it("handles in-credit liability accounts as asset contributions", () => {
    const data = baseData({
      accounts: [
        { id: "card", name: "Card", normalSide: "liability", category: "credit_card" }
      ],
      updates: [{ date: "2026-02-27", accountId: "card", balance: -30 }]
    });

    const position = computePosition(data);
    expect(position.totals).toEqual({
      assets: 30,
      liabilities: 0,
      netWorth: 30
    });
    expect(position.rows[0]?.contribution).toEqual({
      asset: 30,
      liability: 0
    });
  });

  it("omits latest and contribution when an account has no updates", () => {
    const data = baseData({
      accounts: [{ id: "cash", name: "Cash", normalSide: "asset", category: "cash" }],
      updates: []
    });

    const position = computePosition(data);
    expect(position.rows[0]?.latest).toBeUndefined();
    expect(position.rows[0]?.contribution).toBeUndefined();
    expect(position.totals).toEqual({
      assets: 0,
      liabilities: 0,
      netWorth: 0
    });
    expect(position.breakdowns).toBeUndefined();
  });

  it("computes totals and optional category/owner breakdowns from contributing rows", () => {
    const data = baseData({
      accounts: [
        {
          id: "cash",
          name: "Cash",
          normalSide: "asset",
          category: "cash",
          owner: "dan"
        },
        {
          id: "card",
          name: "Card",
          normalSide: "liability",
          category: "credit_card",
          owner: "dan"
        },
        {
          id: "loan",
          name: "Loan",
          normalSide: "liability",
          category: "debt",
          owner: "joint"
        },
        {
          id: "brokerage",
          name: "Brokerage",
          normalSide: "asset",
          category: "investments",
          owner: "dan"
        }
      ],
      updates: [
        { date: "2026-02-27", accountId: "cash", balance: 100 },
        { date: "2026-02-27", accountId: "card", balance: 40 },
        { date: "2026-02-27", accountId: "loan", balance: -10 }
      ]
    });

    const position = computePosition(data);
    expect(position.totals).toEqual({
      assets: 110,
      liabilities: 40,
      netWorth: 70
    });

    expect(position.breakdowns?.byCategory).toEqual({
      cash: { assets: 100, liabilities: 0, netWorth: 100 },
      credit_card: { assets: 0, liabilities: 40, netWorth: -40 },
      debt: { assets: 10, liabilities: 0, netWorth: 10 }
    });

    expect(position.breakdowns?.byOwner).toEqual({
      dan: { assets: 100, liabilities: 40, netWorth: 60 },
      joint: { assets: 10, liabilities: 0, netWorth: 10 }
    });

    const brokerage = position.rows.find((row) => row.accountId === "brokerage");
    expect(brokerage?.latest).toBeUndefined();
    expect(brokerage?.contribution).toBeUndefined();
  });
});
