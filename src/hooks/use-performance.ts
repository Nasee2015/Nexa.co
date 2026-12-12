import * as React from "react"
import {
  PerformanceContext,
  type PerformanceContextValue,
} from "@/context/performance-context"

export function usePerformance(): PerformanceContextValue {
  const context = React.useContext(PerformanceContext)
  if (!context) {
    throw new Error("usePerformance must be used within a PerformanceProvider")
  }
  return context
}
