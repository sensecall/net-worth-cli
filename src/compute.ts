import type { Account, NetWorthData, Update } from "./schema.js";

export type PositionContribution = {
  asset: number;
  liability: number;
};

export type PositionLatest = {
  date: string;
  balance: number;
  currency?: string;
  id?: string;
  createdAt?: string;
};

export type PositionRow = {
  accountId: string;
  accountName: string;
  normalSide: "asset" | "liability";
  category: string;
  owner?: string;
  currency?: string;
  latest?: PositionLatest;
  contribution?: PositionContribution;
};

export type PositionBucket = {
  assets: number;
  liabilities: number;
  netWorth: number;
};

export type Position = {
  asOf: "latest";
  totals: PositionBucket;
  rows: PositionRow[];
  breakdowns?: {
    byCategory: Record<string, PositionBucket>;
    byOwner: Record<string, PositionBucket>;
  };
};

function deriveContribution(account: Account, balance: number): PositionContribution {
  if (account.normalSide === "asset") {
    return {
      asset: Math.max(balance, 0),
      liability: Math.max(-balance, 0)
    };
  }

  return {
    asset: Math.max(-balance, 0),
    liability: Math.max(balance, 0)
  };
}

function shouldReplaceCurrent(current: Update, candidate: Update): boolean {
  if (candidate.date > current.date) {
    return true;
  }
  if (candidate.date < current.date) {
    return false;
  }

  if (current.createdAt !== undefined && candidate.createdAt !== undefined) {
    if (candidate.createdAt > current.createdAt) {
      return true;
    }
    if (candidate.createdAt < current.createdAt) {
      return false;
    }
    return true;
  }

  if (current.id !== undefined && candidate.id !== undefined) {
    if (candidate.id > current.id) {
      return true;
    }
    if (candidate.id < current.id) {
      return false;
    }
    return true;
  }

  return true;
}

function newBucket(): PositionBucket {
  return {
    assets: 0,
    liabilities: 0,
    netWorth: 0
  };
}

function addToBucket(bucket: PositionBucket, contribution: PositionContribution): void {
  bucket.assets += contribution.asset;
  bucket.liabilities += contribution.liability;
  bucket.netWorth = bucket.assets - bucket.liabilities;
}

function addBreakdown(
  map: Record<string, PositionBucket>,
  key: string,
  contribution: PositionContribution
): void {
  if (map[key] === undefined) {
    map[key] = newBucket();
  }

  addToBucket(map[key], contribution);
}

export function selectLatestUpdates(data: NetWorthData): Map<string, Update> {
  const latestByAccount = new Map<string, Update>();

  for (const update of data.updates) {
    const current = latestByAccount.get(update.accountId);
    if (current === undefined || shouldReplaceCurrent(current, update)) {
      latestByAccount.set(update.accountId, update);
    }
  }

  return latestByAccount;
}

export function computePosition(data: NetWorthData): Position {
  const latestByAccount = selectLatestUpdates(data);
  const rows: PositionRow[] = [];
  const totals = newBucket();
  const byCategory: Record<string, PositionBucket> = {};
  const byOwner: Record<string, PositionBucket> = {};
  let hasContributions = false;

  for (const account of data.accounts) {
    const row: PositionRow = {
      accountId: account.id,
      accountName: account.name,
      normalSide: account.normalSide,
      category: account.category
    };

    if (account.owner !== undefined) {
      row.owner = account.owner;
    }
    if (account.currency !== undefined) {
      row.currency = account.currency;
    }

    const latest = latestByAccount.get(account.id);
    if (latest !== undefined) {
      const latestValue: PositionLatest = {
        date: latest.date,
        balance: latest.balance
      };

      if (latest.currency !== undefined) {
        latestValue.currency = latest.currency;
      }
      if (latest.id !== undefined) {
        latestValue.id = latest.id;
      }
      if (latest.createdAt !== undefined) {
        latestValue.createdAt = latest.createdAt;
      }

      const contribution = deriveContribution(account, latest.balance);

      row.latest = latestValue;
      row.contribution = contribution;

      addToBucket(totals, contribution);
      addBreakdown(byCategory, account.category, contribution);
      if (account.owner !== undefined) {
        addBreakdown(byOwner, account.owner, contribution);
      }

      hasContributions = true;
    }

    rows.push(row);
  }

  const position: Position = {
    asOf: "latest",
    totals,
    rows
  };

  if (hasContributions) {
    position.breakdowns = {
      byCategory,
      byOwner
    };
  }

  return position;
}
