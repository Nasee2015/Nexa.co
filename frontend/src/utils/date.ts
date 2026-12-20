export const IST_TIMEZONE = "Asia/Kolkata";

function extractIstDateParts(input: Date): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(input);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  return { year, month, day };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function getTodayIstIso(now: Date = new Date()): string {
  const { year, month, day } = extractIstDateParts(now);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getIstDateOffsetIso(days: number, from: Date = new Date()): string {
  const { year, month, day } = extractIstDateParts(from);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

export function getIstMonthStartIso(from: Date = new Date()): string {
  const { year, month } = extractIstDateParts(from);
  return `${year}-${pad2(month)}-01`;
}

export function getCurrentIstMonthKey(now: Date = new Date()): string {
  const { year, month } = extractIstDateParts(now);
  return `${year}-${pad2(month)}`;
}

export function toIstDateIso(
  input: Date | string | number | null | undefined,
): string {
  if (input === null || input === undefined || input === "") {
    return "";
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      const prefix = trimmed.slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(prefix) ? prefix : "";
    }
    return getTodayIstIso(parsed);
  }
  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return getTodayIstIso(parsed);
}

export function formatDate(
  input: Date | string | number | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "short",
    year: "numeric",
  },
): string {
  if (input === null || input === undefined || input === "") {
    return "—";
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split("-").map(Number);
      return new Intl.DateTimeFormat("en-IN", {
        ...options,
        timeZone: "UTC",
      }).format(new Date(Date.UTC(y, m - 1, d)));
    }
  }

  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    ...options,
  }).format(parsed);
}

export function formatDateTime(
  input: Date | string | number | null | undefined,
): string {
  return formatDate(input, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: IST_TIMEZONE,
  });
}
