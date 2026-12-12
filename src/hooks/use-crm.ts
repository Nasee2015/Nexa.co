import * as React from "react"
import { CrmContext, type CrmContextValue } from "@/context/crm-context"

export function useCrm(): CrmContextValue {
  const context = React.useContext(CrmContext)
  if (!context) {
    throw new Error("useCrm must be used within a CrmProvider")
  }
  return context
}
