import * as React from "react"
import { ModuleContext, type ModuleContextValue } from "@/context/module-context"

export function useModules(): ModuleContextValue {
  const context = React.useContext(ModuleContext)
  if (!context) {
    throw new Error("useModules must be used within a ModuleProvider")
  }
  return context
}
