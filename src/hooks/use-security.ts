import * as React from "react"
import {
  SecurityContext,
  type SecurityContextValue,
} from "@/context/security-context"

export function useSecurity(): SecurityContextValue {
  const ctx = React.useContext(SecurityContext)
  if (!ctx) {
    throw new Error("useSecurity must be used within a SecurityProvider")
  }
  return ctx
}
