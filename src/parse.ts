import { NetWorthDataSchema, type NetWorthData } from "./schema.js";

export function parseNetWorthData(input: unknown): NetWorthData {
  return NetWorthDataSchema.parse(input);
}
