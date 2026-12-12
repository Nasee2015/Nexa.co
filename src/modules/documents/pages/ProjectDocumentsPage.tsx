import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { FolderTree } from "lucide-react"
import { PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useDelivery } from "@/hooks/use-delivery"
import { useDocuments } from "@/hooks/use-documents"
import { useToast } from "@/hooks/use-toast"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const ProjectDocumentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients, projects } = useDelivery()
  const { files, folders, ensureProjectFolderHierarchy } = useDocuments()
  const { success, info } = useToast()

  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const [selectedProjectId, setSelectedProjectId] = React.useState("")
  const activeProject =
    companyProjects.find((p) => p.id === selectedProjectId) ??
    companyProjects[0] ??
    null

  const projectFolders = React.useMemo(
    () =>
      folders.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (!activeProject || f.projectId === activeProject.id)
      ),
    [folders, activeCompany.id, activeProject]
  )

  const projectFiles = React.useMemo(
    () =>
      files.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (!activeProject
            ? Boolean(f.projectId)
            : f.projectId === activeProject.id)
      ),
    [files, activeCompany.id, activeProject]
  )

  const handleProvisionFolders = () => {
    if (!activeProject) return
    const client = clients.find((c) => c.id === activeProject.clientId)
    const created = ensureProjectFolderHierarchy({
      companyId: activeCompany.id,
      clientId: activeProject.clientId,
      clientName: client?.clientName ?? "Client",
      projectId: activeProject.id,
      projectName: activeProject.projectName,
    })
    if (created.length === 0) {
      info(
        "Project folder tree ready",
        "Documents, Scripts, Posters, Videos, Deliverables, and Reports already provisioned."
      )
    } else {
      success(
        `Provisioned ${created.length} Drive folder(s)`,
        `Created Client -> Projects -> ${activeProject.projectName} hierarchy.`
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Project Documents & Deliverables"
        description={`Organized under Clients / Client / Projects / Project / {Documents, Scripts, Posters, Videos, Deliverables, Reports} for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Project Docs" },
        ]}
        actions={
          activeProject && (
            <Button size="sm" variant="outline" onClick={handleProvisionFolders}>
              <FolderTree className="mr-1.5 h-4 w-4" />
              Provision Project Drive Tree
            </Button>
          )
        }
      />

      <DocumentsSubNav />

      {companyProjects.length > 0 && (
        <div className="max-w-sm">
          <SelectInput
            label="Select Project"
            value={activeProject?.id ?? ""}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            options={companyProjects.map((p) => ({
              value: p.id,
              label: `${p.projectCode} — ${p.projectName}`,
            }))}
          />
        </div>
      )}

      <FileExplorerPanel
        companyId={activeCompany.id}
        files={projectFiles}
        folders={projectFolders}
        defaultCategory="Project"
        defaultFolderId={projectFolders[0]?.id ?? null}
        clientId={activeProject?.clientId ?? null}
        projectId={activeProject?.id ?? null}
        emptyTitle="No files in this project yet"
      />
    </div>
  )
}
