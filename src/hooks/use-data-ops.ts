import * as React from "react"
import {
  DataOpsContext,
  type DataOpsContextValue,
} from "@/context/data-ops-context"

export function useDataOps(): DataOpsContextValue {
  const ctx = React.useContext(DataOpsContext)
  if (!ctx) {
    throw new Error("useDataOps must be used within a DataOpsProvider")
  }
  return ctx
}
