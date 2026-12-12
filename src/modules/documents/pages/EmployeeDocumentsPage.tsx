import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useDocuments } from "@/hooks/use-documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const EmployeeDocumentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { files, folders } = useDocuments()

  const companyStaff = React.useMemo(
    () =>
      staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const [selectedEmpId, setSelectedEmpId] = React.useState("")

  const hrFolders = React.useMemo(
    () =>
      folders.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (f.folderCategory === "HR" ||
            f.folderCategory === "Employee Documents" ||
            f.folderCategory === "Employees")
      ),
    [folders, activeCompany.id]
  )

  const empFiles = React.useMemo(
    () =>
      files.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          f.fileCategory === "Employee HR" &&
          (!selectedEmpId || f.membershipId === selectedEmpId)
      ),
    [files, activeCompany.id, selectedEmpId]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Employee & HR Documents"
        description={`Contracts, onboarding packets, and compliance files stored under HR / Employee Documents for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Employee Docs" },
        ]}
      />

      <DocumentsSubNav />

      {companyStaff.length > 0 && (
        <div className="max-w-sm">
          <SelectInput
            label="Filter by Employee"
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            options={[
              { value: "", label: "All Employee Documents" },
              ...companyStaff.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.role})`,
              })),
            ]}
          />
        </div>
      )}

      <FileExplorerPanel
        companyId={activeCompany.id}
        files={empFiles}
        folders={hrFolders}
        defaultCategory="Employee HR"
        defaultFolderId={hrFolders[0]?.id ?? null}
        membershipId={selectedEmpId || null}
        emptyTitle="No employee HR documents uploaded yet"
      />
    </div>
  )
}
