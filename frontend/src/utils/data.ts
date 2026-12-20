export interface PaginationSlice<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): PaginationSlice<T> {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    totalItems,
    totalPages,
    currentPage,
    pageSize: safePageSize,
  };
}

export function filterCollection<T>(
  items: readonly T[],
  query: string,
  getSearchableText: (item: T) => string,
  predicate?: (item: T) => boolean,
): T[] {
  const normalizedQuery = query.trim().toLowerCase();

  return items.filter((item) => {
    if (predicate && !predicate(item)) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return getSearchableText(item).toLowerCase().includes(normalizedQuery);
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function normalizeErrorMessage(
  error: unknown,
  fallback = "An unexpected operation error occurred. Please try again.",
): string {
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

export function resolveDefaultDirectContactSourceValue(
  sources: ReadonlyArray<{ id: string; name: string; isActive: boolean }>,
): string {
  const match = sources.find(
    (s) =>
      s.isActive &&
      s.name.trim().replace(/\s+/g, " ").toLowerCase() === "direct contact",
  );
  return match ? match.id : "name:Direct Contact";
}

export type CompactCardStatusTone =
  | "new_enquiry"
  | "contacted"
  | "interested"
  | "demo"
  | "followup"
  | "admission"
  | "lost"
  | "call_not_connected"
  | "busy";

export interface CompactCardAppearance {
  readonly tone: CompactCardStatusTone;
  readonly containerClass: string;
  readonly isDarkBg: boolean;
}

export function resolveCompactCardAppearance(lead: {
  stageName?: string | null;
  status?: string | null;
  latestCallOutcome?: string | null;
}): CompactCardAppearance {
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();

  if (
    statusLower === "converted" ||
    statusLower === "won" ||
    stageLower === "admission" ||
    stageLower === "admission won"
  ) {
    return {
      tone: "admission",
      containerClass: "border-emerald-700 bg-emerald-600 hover:bg-emerald-700",
      isDarkBg: true,
    };
  }

  if (statusLower === "lost" || stageLower === "lost") {
    return {
      tone: "lost",
      containerClass: "border-red-700 bg-red-600 hover:bg-red-700",
      isDarkBg: true,
    };
  }

  if (
    stageLower === "to demo" ||
    stageLower === "demo booked" ||
    stageLower === "demo scheduled" ||
    stageLower === "demo completed"
  ) {
    return {
      tone: "demo",
      containerClass: "border-yellow-300 bg-yellow-50 hover:bg-yellow-100/70",
      isDarkBg: false,
    };
  }

  if (stageLower === "interested") {
    return {
      tone: "interested",
      containerClass: "border-emerald-300 bg-emerald-50 hover:bg-emerald-100/70",
      isDarkBg: false,
    };
  }

  if (
    stageLower === "busy" ||
    stageLower === "call not connected" ||
    stageLower === "not connected" ||
    outcomeLower === "busy" ||
    outcomeLower === "not connected" ||
    outcomeLower === "call not connected"
  ) {
    return {
      tone: stageLower === "busy" || outcomeLower === "busy" ? "busy" : "call_not_connected",
      containerClass: "border-slate-950 bg-slate-900 hover:bg-slate-800",
      isDarkBg: true,
    };
  }

  if (stageLower === "follow-up" || stageLower === "followup") {
    return {
      tone: "followup",
      containerClass: "border-blue-200 bg-blue-50 hover:bg-blue-100/70",
      isDarkBg: false,
    };
  }

  if (stageLower === "contacted") {
    return {
      tone: "contacted",
      containerClass: "border-sky-200 bg-sky-50 hover:bg-sky-100/70",
      isDarkBg: false,
    };
  }

  return {
    tone: "new_enquiry",
    containerClass: "border-border bg-white hover:bg-slate-50",
    isDarkBg: false,
  };
}
