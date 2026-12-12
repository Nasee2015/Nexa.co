import * as React from "react"
import {
  DocumentContext,
  type DocumentContextValue,
} from "@/context/document-context"

export function useDocuments(): DocumentContextValue {
  const ctx = React.useContext(DocumentContext)
  if (!ctx) {
    throw new Error("useDocuments must be used within a DocumentProvider")
  }
  return ctx
}
