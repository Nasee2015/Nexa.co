import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Plus, Power } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { PageHeading, StatusBadge } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import { TextInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"
import type { LeadSourceRecord } from "@/types/crm"

export const LeadSourcesSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { sources, leads, createLeadSource, toggleLeadSource } = useCrm()
  const { success, warning, error: toastError } = useToast()

  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [sourceName, setSourceName] = React.useState("")

  const companySources = sources.filter(
    (s) => s.companyId === activeCompany.id
  )

  const handleAddSource = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!sourceName.trim()) {
      toastError("Validation failed", "Source name is required.")
      return
    }
    try {
      const created = createLeadSource(activeCompany.id, sourceName)
      setIsAddOpen(false)
      setSourceName("")
      success("Lead Source Added", `"${created.name}" created for ${activeCompany.code}.`)
    } catch (err) {
      toastError(
        "Unable to add source",
        err instanceof Error ? err.message : "Duplicate source."
      )
    }
  }

  const columns: DataTableColumn<LeadSourceRecord>[] = [
    {
      id: "name",
      header: "Source Name",
      accessorKey: "name",
      sortable: true,
      cell: (row) => (
        <span className="font-semibold text-foreground">{row.name}</span>
      ),
    },
    {
      id: "leadCount",
      header: "Leads Captured",
      accessorFn: (row) =>
        leads.filter((l) => l.sourceId === row.id).length,
      sortable: true,
    },
    {
      id: "isActive",
      header: "Status",
      accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
      sortable: true,
      cell: (row) => (
        <StatusBadge
          status={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Inactive"}
        />
      ),
    },
    {
      id: "actions",
      header: "Controls",
      align: "right",
      cell: (row) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 text-xs"
          onClick={() => {
            const next = !row.isActive
            toggleLeadSource(row.id, next)
            if (next) {
              success("Source Activated", `${row.name} is now active.`)
            } else {
              warning("Source Deactivated", `${row.name} hidden from new leads.`)
            }
          }}
        >
          <Power className="h-3 w-3" />
          {row.isActive ? "Disable" : "Enable"}
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Lead Sources Settings"
        description={`Configure acquisition channels and tracking sources for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "CRM", href: "/crm" },
          { label: "Lead Sources" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => setIsAddOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Add Source
          </Button>
        }
      />

      <CrmSubNav />

      <DataTable
        data={companySources}
        columns={columns}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search lead sources..."
        paginated
        pageSize={8}
      />

      <FormDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        title="Add Lead Source"
        description={`Register an acquisition channel for ${activeCompany.name}.`}
        submitLabel="Add Source"
        size="sm"
        onSubmit={handleAddSource}
      >
        <TextInput
          label="Source Name"
          required
          placeholder="e.g., Campus Fair 2026"
          value={sourceName}
          onChange={(e) => setSourceName(e.target.value)}
        />
      </FormDialog>
    </div>
  )
}
