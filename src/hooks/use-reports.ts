import * as React from "react"
import {
  ReportsContext,
  type ReportsContextValue,
} from "@/context/reports-context"

export function useReports(): ReportsContextValue {
  const ctx = React.useContext(ReportsContext)
  if (!ctx) {
    throw new Error("useReports must be used within a ReportsProvider")
  }
  return ctx
}
