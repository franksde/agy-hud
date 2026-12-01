import fs from "node:fs";

export interface ModelQuota {
  remainingFraction: number;
  resetTime: string;
}

export interface Cache {
  timestamp?: string;
  email?: string;
  plan_name?: string;
  models: Record<string, ModelQuota>;
  // Written by the `/usage` refresh: the status-line payload's bucket shape, keyed like "gemini-5h".
  source?: string;
  quota?: Record<string, CachedQuotaBucket>;
}

export interface CachedQuotaBucket {
  remaining_fraction?: number;
  remaining_amount?: number;
  reset_time?: string;
  disabled?: boolean;
}

export function validQuotaAmount(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0;
}

// Amounts carry no unit or scale: at most two decimals, a suffix from a million on, a bounded width.
export function formatQuotaAmount(amount: number): string {
  if (amount > 0 && amount < 0.01) return "<0.01";
  const units: Array<[number, string, number]> = [[1, "", 1e6], [1e6, "M", 1000], [1e9, "B", 1000], [1e12, "T", 1000]];
  for (const [size, suffix, limit] of units) {
    // Compared after rounding, so 999,999.999 reads "1M" rather than "1000000".
    const value = Number((amount / size).toFixed(2));
    if (value < limit) return `${value}${suffix}`;
  }
  return ">999T";
}

export function load(cachePath: string): [Cache | null, boolean] {
  let raw: string;
  try {
    raw = fs.readFileSync(cachePath, "utf8");
  } catch {
    return [null, false];
  }
  try {
    const cache = JSON.parse(raw) as Cache;
    if (cache.models === null || typeof cache.models !== "object") {
      cache.models = {};
    }
    return [cache, true];
  } catch {
    return [null, false];
  }
}

export function matchModel(cache: Cache | null | undefined, model: string): [ModelQuota | null, boolean] {
  if (!cache) {
    return [null, false];
  }
  if (Object.prototype.hasOwnProperty.call(cache.models, model)) {
    return [cache.models[model], true];
  }
  const needle = normalize(model);
  for (const [label, quota] of Object.entries(cache.models)) {
    const haystack = normalize(label);
    if (haystack.includes(needle) || needle.includes(haystack)) {
      return [quota, true];
    }
  }
  return [null, false];
}

export function usagePercent(quota: ModelQuota): number {
  let remaining = quota.remainingFraction;
  if (remaining < 0) remaining = 0;
  if (remaining > 1) remaining = 1;
  return Math.trunc((1 - remaining) * 100 + 0.5);
}

const goZeroTimeMs = Date.parse("0001-01-01T00:00:00Z");

// Go / protobuf unset timestamps serialize as Unix epoch 0 ("1970-01-01T00:00:00Z") or Go's zero
// time ("0001-01-01T00:00:00Z"). Antigravity CLI 1.5.15+ sends epoch 0 on untouched buckets.
export function isUnsetResetTime(resetMs: number): boolean {
  return resetMs === 0 || resetMs === goZeroTimeMs;
}

export function formatResetCountdown(reset: string, now: Date): string {
  if (typeof reset !== "string" || reset === "") {
    return "";
  }
  const target = new Date(reset.replace("Z", "+00:00"));
  if (Number.isNaN(target.getTime()) || isUnsetResetTime(target.getTime())) {
    return "";
  }
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return "00:00";
  }
  const totalMinutes = Math.trunc(diffMs / 60000);
  const hours = Math.trunc(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${pad2(hours)}:${pad2(minutes)}`;
}
function normalize(input: string): string {
  let out = input.toLowerCase();
  for (const old of ["gemini", "(", ")", "-", "_"]) {
    out = out.split(old).join(" ");
  }
  return out.trim().split(/\s+/).filter(Boolean).join(" ");
}

function pad2(n: number): string {
  if (n < 10) {
    return `0${formatInt(n)}`;
  }
  return formatInt(n);
}

function formatInt(n: number): string {
  return Math.trunc(n).toString(10);
}
