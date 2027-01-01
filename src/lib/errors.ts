import type { Key } from "./i18n";

// Database rule -> message for the person
const MAP: Record<string, Key> = { "bid too low": "e_low", "over limit": "e_limit", "verification required": "e_verify", "auction closed": "e_closed", "already highest": "e_lead", "end time out of range": "e_time", "too many auctions": "e_many" };
export const explain = (e: unknown): Key => MAP[(e as { message?: string })?.message ?? ""] ?? "failed";
