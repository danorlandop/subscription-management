import type { ApiResponse } from "./api";
import type { api } from "./api";

export type Sub = ApiResponse<typeof api, "listSubscriptions">["subscriptions"][number];

export const parseDate = (s: string): Date => new Date(`${s}T00:00:00`);
export const toKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = (): Date => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

function addMonthsClamped(anchor: Date, months: number): Date {
  const y = anchor.getFullYear(), m = anchor.getMonth() + months;
  const lastDay = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(anchor.getDate(), lastDay));
}

/** All charge dates for a subscription inside [start, end] inclusive. */
export function occurrencesIn(sub: Sub, start: Date, end: Date): Date[] {
  if (!sub.nextDue || sub.status === "paused" || sub.status === "cancelled") return [];
  const anchor = parseDate(sub.nextDue);
  const out: Date[] = [];
  if (sub.cycle === "weekly") {
    const week = 7 * 86400000;
    let k = Math.ceil((start.getTime() - anchor.getTime()) / week);
    for (let d = new Date(anchor.getTime() + k * week); d <= end; d = new Date(d.getTime() + week)) {
      if (d >= start) out.push(d);
      if (++k > 600) break;
    }
    return out;
  }
  const step = sub.cycle === "yearly" ? 12 : 1;
  // Start a bit before the window, walk forward.
  let months = (start.getFullYear() - anchor.getFullYear()) * 12 + (start.getMonth() - anchor.getMonth()) - step;
  months = Math.floor(months / step) * step;
  for (let i = 0; i < 240; i++, months += step) {
    const d = addMonthsClamped(anchor, months);
    if (d > end) break;
    if (d >= start) out.push(d);
  }
  return out;
}

export function nextOccurrence(sub: Sub, from: Date = today()): Date | null {
  const horizon = new Date(from.getFullYear() + 2, from.getMonth(), from.getDate());
  return occurrencesIn(sub, from, horizon)[0] ?? null;
}

export const monthlyEquivCents = (sub: Sub): number =>
  sub.cycle === "weekly" ? (sub.amountCents * 52) / 12
  : sub.cycle === "yearly" ? sub.amountCents / 12
  : sub.amountCents;

export const isLive = (sub: Sub): boolean => sub.status === "active" || sub.status === "billing_problem";

export function money(cents: number, currency: "CAD" | "USD" = "CAD", approximate = false): string {
  const v = (cents / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${approximate ? "~" : ""}${currency === "USD" ? "US$" : "$"}${v}`;
}

export const monthName = (d: Date): string => d.toLocaleDateString("en-CA", { month: "long" });
export const dayLabel = (d: Date): string =>
  d.toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric" });

export function relativeDay(d: Date): string {
  const diff = Math.round((d.getTime() - today().getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  return dayLabel(d);
}

export const monogram = (name: string): string => {
  const words = name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase();
  return (words[0] ?? "?").slice(0, 1).toUpperCase();
};
