import * as React from "react"
import { HrContext, type HrContextValue } from "@/context/hr-context"

export function useHr(): HrContextValue {
  const context = React.useContext(HrContext)
  if (!context) {
    throw new Error("useHr must be used within an HrProvider")
  }
  return context
}
