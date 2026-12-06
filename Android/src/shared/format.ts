export function currencyPrefix(currency?: string | null): string {
  const c = (currency ?? "").toUpperCase();
  if (c === "INR") return "₹";
  if (c === "USD") return "$";
  if (c === "EUR") return "€";
  if (c === "GBP") return "£";
  return "";
}

export function fmt(n: number | null | undefined, digits = 2, currency?: string | null): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  const isInr = (currency ?? "").toUpperCase() === "INR";
  const neg = n < 0;
  const formatted = Math.abs(n).toLocaleString(isInr ? "en-IN" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const prefix = currency ? currencyPrefix(currency) : "";
  return `${neg ? "-" : ""}${prefix}${formatted}`;
}

/**
 * Formats large numbers.
 * For INR: uses Indian Lakh / Crore notation (Lakh Cr, Cr, L).
 * For USD/EUR/Volume: uses international T / B / M / K notation.
 */
export function fmtBig(n: number | null | undefined, currency?: string | null): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  const isInr = (currency ?? "").toUpperCase() === "INR";
  const abs = Math.abs(n);
  if (isInr) {
    if (abs >= 1e12) return `₹${(n / 1e12).toFixed(2)}L Cr`;
    if (abs >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
    return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  }
  const p = currency ? currencyPrefix(currency) : "";
  if (abs >= 1e12) return `${p}${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${p}${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${p}${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${p}${(n / 1e3).toFixed(1)}K`;
  return `${p}${n}`;
}

export function pctClass(n: number | null | undefined): "up" | "down" | "dim" {
  if (n === null || n === undefined || !isFinite(n)) return "dim";
  return n >= 0 ? "up" : "down";
}

export function fmtISTTime(input: number | string | Date | null | undefined): string {
  if (input === null || input === undefined) return "—";
  const d =
    input instanceof Date
      ? input
      : typeof input === "number"
      ? new Date(input > 1e12 ? input : input * 1000)
      : new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return (
    d.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }) + " IST"
  );
}

export function getNSEMarketState(now = new Date()): {
  open: boolean;
  preOpen: boolean;
  label: "NSE OPEN" | "NSE PRE-OPEN" | "NSE CLOSED";
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  const mins = hour * 60 + minute;

  if (isWeekday && mins >= 555 && mins < 930) {
    return { open: true, preOpen: false, label: "NSE OPEN" }; // 09:15 - 15:30 IST
  }
  if (isWeekday && mins >= 540 && mins < 555) {
    return { open: false, preOpen: true, label: "NSE PRE-OPEN" }; // 09:00 - 09:15 IST
  }
  return { open: false, preOpen: false, label: "NSE CLOSED" };
}
