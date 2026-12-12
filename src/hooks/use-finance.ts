import * as React from "react"
import {
  FinanceContext,
  type FinanceContextValue,
} from "@/context/finance-context"

export function useFinance(): FinanceContextValue {
  const context = React.useContext(FinanceContext)
  if (!context) {
    throw new Error("useFinance must be used within a FinanceProvider")
  }
  return context
}
