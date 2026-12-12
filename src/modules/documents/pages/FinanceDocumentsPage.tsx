import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useDocuments } from "@/hooks/use-documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const FinanceDocumentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { files, folders } = useDocuments()

  const finFolders = React.useMemo(
    () =>
      folders.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (f.folderCategory === "Finance" ||
            f.folderCategory === "Invoices" ||
            f.folderCategory === "Quotations" ||
            f.folderCategory === "Receipts")
      ),
    [folders, activeCompany.id]
  )

  const finFiles = React.useMemo(
    () =>
      files.filter(
        (f) => f.companyId === activeCompany.id && f.fileCategory === "Finance"
      ),
    [files, activeCompany.id]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Finance Documents Vault"
        description={`Client invoices, accepted quotations, and vendor payment receipts under Finance / {Invoices, Quotations, Receipts} for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Finance Docs" },
        ]}
      />

      <DocumentsSubNav />

      <FileExplorerPanel
        companyId={activeCompany.id}
        files={finFiles}
        folders={finFolders}
        defaultCategory="Finance"
        defaultFolderId={finFolders[0]?.id ?? null}
        emptyTitle="No finance documents uploaded yet"
      />
    </div>
  )
}
