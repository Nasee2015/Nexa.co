import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useDelivery } from "@/hooks/use-delivery"
import { useDocuments } from "@/hooks/use-documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const ClientDocumentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients } = useDelivery()
  const { files, folders } = useDocuments()

  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const [selectedClientId, setSelectedClientId] = React.useState("")
  const activeClientId = selectedClientId || companyClients[0]?.id || ""

  const clientFolders = React.useMemo(
    () =>
      folders.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (f.clientId === activeClientId || f.folderCategory === "Clients")
      ),
    [folders, activeCompany.id, activeClientId]
  )

  const clientFiles = React.useMemo(
    () =>
      files.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (!activeClientId
            ? f.fileCategory === "Client" || Boolean(f.clientId)
            : f.clientId === activeClientId)
      ),
    [files, activeCompany.id, activeClientId]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Client Documents"
        description={`Browse and upload client agreements, briefs, and shared deliverables under Clients / <Client Name> for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Client Docs" },
        ]}
      />

      <DocumentsSubNav />

      {companyClients.length > 0 && (
        <div className="max-w-sm">
          <SelectInput
            label="Filter by Client"
            value={activeClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            options={[
              { value: "", label: "All Client Documents" },
              ...companyClients.map((c) => ({
                value: c.id,
                label: c.clientName,
              })),
            ]}
          />
        </div>
      )}

      <FileExplorerPanel
        companyId={activeCompany.id}
        files={clientFiles}
        folders={clientFolders}
        defaultCategory="Client"
        defaultFolderId={clientFolders[0]?.id ?? null}
        clientId={activeClientId || null}
        emptyTitle="No documents linked to this client"
      />
    </div>
  )
}
