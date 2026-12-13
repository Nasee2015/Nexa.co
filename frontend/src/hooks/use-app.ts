import * as React from "react"
import { AppContext, type AppContextValue } from "@/contexts"

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext)
  if (!ctx) {
    throw new Error("useApp must be used within AppProvider")
  }
  return ctx
}
