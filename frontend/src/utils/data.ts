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
