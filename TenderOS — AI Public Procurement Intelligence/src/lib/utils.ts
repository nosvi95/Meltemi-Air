import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const fmtEUR = (n?: number | null, compact = false) =>
  n == null ? "—" : new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0, notation: compact ? "compact" : "standard" }).format(n);

export const fmtDate = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Athens" }).format(new Date(iso)) : "—";

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" }).format(new Date(iso)) : "—";

export function daysUntil(iso?: string | null, now = new Date()) {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}

export function relativeDays(iso?: string | null) {
  const d = daysUntil(iso);
  if (d === null) return "No deadline";
  if (d < 0) return `Closed ${-d}d ago`;
  if (d === 0) return "Today";
  return `${d} day${d === 1 ? "" : "s"} left`;
}
