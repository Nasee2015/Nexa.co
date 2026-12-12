import * as React from "react"
import { createDefaultFilterState } from "@/services/reports"
import type { AnalyticsFilterState, DateRangePreset } from "@/types/reports"

export function useCompanyAnalyticsFilters(
  companyId: string,
  timezone: string = "UTC",
  defaultPreset: DateRangePreset = "this_year"
): [AnalyticsFilterState, (next: AnalyticsFilterState) => void] {
  const [byCompany, setByCompany] = React.useState<
    Record<string, AnalyticsFilterState>
  >({})

  const activeFilters = React.useMemo(
    () =>
      byCompany[companyId] ??
      createDefaultFilterState(timezone, defaultPreset),
    [byCompany, companyId, timezone, defaultPreset]
  )

  const setFilters = React.useCallback(
    (next: AnalyticsFilterState) => {
      setByCompany((prev) => ({
        ...prev,
        [companyId]: next,
      }))
    },
    [companyId]
  )

  return [activeFilters, setFilters]
}
