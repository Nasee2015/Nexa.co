import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Edit, Eye, Plus, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DataTable,
  type DataTableAction,
  type DataTableColumn,
} from "@/components/data-table"
import {
  FilterDropdown,
  PageHeading,
  StatusBadge,
} from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"
import { LeadDetailsDialog } from "../components/LeadDetailsDialog"
import { LeadFormDialog } from "../components/LeadFormDialog"
import type { LeadRecord } from "@/types/crm"

export const LeadsListPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { leads, stages, sources, staff, autoAssignLead } = useCrm()
  const { success, error: toastError } = useToast()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [stageFilter, setStageFilter] = React.useState<string[]>([])
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [editingLead, setEditingLead] = React.useState<LeadRecord | null>(null)
  const [detailsLead, setDetailsLead] = React.useState<LeadRecord | null>(null)

  const companyLeads = React.useMemo(
    () => leads.filter((l) => l.companyId === activeCompany.id),
    [leads, activeCompany.id]
  )

  const companyStages = React.useMemo(
    () => stages.filter((s) => s.companyId === activeCompany.id),
    [stages, activeCompany.id]
  )

  const filteredLeads = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyLeads.filter((l) => {
      const matchesSearch =
        !q ||
        l.leadName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q)
      const matchesStage =
        stageFilter.length === 0 || stageFilter.includes(l.stageId)
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(l.status)
      return matchesSearch && matchesStage && matchesStatus
    })
  }, [companyLeads, searchQuery, stageFilter, statusFilter])

  const columns: DataTableColumn<LeadRecord>[] = [
    {
      id: "leadName",
      header: "Lead / Contact",
      accessorKey: "leadName",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold text-foreground">{row.leadName}</div>
          <div className="text-[11px] text-muted-foreground">
            {row.phone || "No phone"} • {row.email || "No email"}
          </div>
        </div>
      ),
    },
    {
      id: "stageId",
      header: "Stage",
      accessorFn: (row) =>
        stages.find((s) => s.id === row.stageId)?.name ?? "Unknown",
      sortable: true,
      cell: (row) => {
        const st = stages.find((s) => s.id === row.stageId)
        return (
          <Badge variant="outline" className="gap-1.5 text-[11px]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: st?.color ?? "#64748b" }}
            />
            {st?.name ?? "Stage"}
          </Badge>
        )
      },
    },
    {
      id: "sourceId",
      header: "Source",
      accessorFn: (row) =>
        sources.find((s) => s.id === row.sourceId)?.name ?? "—",
      headerClassName: "hidden md:table-cell",
      className: "hidden md:table-cell text-muted-foreground",
    },
    {
      id: "assignedTo",
      header: "Assignee",
      accessorFn: (row) =>
        staff.find((s) => s.id === row.assignedTo)?.name ?? "Unassigned",
      sortable: true,
      cell: (row) => {
        const owner = staff.find((s) => s.id === row.assignedTo)
        return owner ? (
          <span className="font-medium text-foreground">{owner.name}</span>
        ) : (
          <Badge variant="warning" className="text-[10px]">
            Unassigned
          </Badge>
        )
      },
    },
    {
      id: "priority",
      header: "Priority",
      accessorKey: "priority",
      sortable: true,
      headerClassName: "hidden lg:table-cell",
      className: "hidden lg:table-cell",
      cell: (row) => (
        <Badge
          variant={
            row.priority === "Urgent"
              ? "destructive"
              : row.priority === "High"
              ? "warning"
              : "secondary"
          }
          className="text-[10px]"
        >
          {row.priority}
        </Badge>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <StatusBadge
          status={
            row.status === "Converted" || row.status === "Won"
              ? "approved"
              : row.status === "Lost"
              ? "rejected"
              : "active"
          }
          label={row.status}
        />
      ),
    },
  ]

  const actions: DataTableAction<LeadRecord>[] = [
    {
      label: "View Lead Details",
      icon: Eye,
      onClick: (row) => setDetailsLead(row),
    },
    {
      label: "Edit Lead",
      icon: Edit,
      onClick: (row) => setEditingLead(row),
    },
    {
      label: "Auto-Assign Lead",
      icon: Sparkles,
      onClick: (row) => {
        try {
          const assignee = autoAssignLead(activeCompany.id, row.id)
          success(
            "Lead Auto-Assigned",
            `${row.leadName} assigned to ${assignee.name}.`
          )
        } catch (err) {
          toastError(
            "Auto-Assign Failed",
            err instanceof Error ? err.message : "No available staff."
          )
        }
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Leads Directory"
        description={`Search, filter, assign, and convert leads scoped to ${activeCompany.name} (${activeCompany.code}).`}
        breadcrumbs={[{ label: "CRM", href: "/crm" }, { label: "Leads List" }]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setEditingLead(null)
              setIsAddOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Lead</span>
          </Button>
        }
      />

      <CrmSubNav />

      <DataTable
        data={filteredLeads}
        columns={columns}
        getRowId={(r) => r.id}
        searchable
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search lead name, email, or phone..."
        toolbarFilters={
          <>
            <FilterDropdown
              label="Stage"
              multiple
              options={companyStages.map((s) => ({
                label: s.name,
                value: s.id,
              }))}
              selectedValues={stageFilter}
              onSelectionChange={setStageFilter}
            />
            <FilterDropdown
              label="Status"
              multiple
              options={["Open", "Won", "Lost", "Converted"].map((st) => ({
                label: st,
                value: st,
              }))}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
          </>
        }
        selectable
        actions={actions}
        onRowClick={(row) => setDetailsLead(row)}
        paginated
        pageSize={8}
        pageSizeOptions={[5, 8, 15]}
        emptyTitle="No leads match your filters"
        emptyDescription="Create a new lead or clear active filters."
        emptyActionLabel="Reset filters"
        onEmptyAction={() => {
          setSearchQuery("")
          setStageFilter([])
          setStatusFilter([])
        }}
      />

      <LeadFormDialog
        open={isAddOpen || Boolean(editingLead)}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false)
            setEditingLead(null)
          }
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingLead={editingLead}
      />

      <LeadDetailsDialog
        lead={detailsLead}
        open={Boolean(detailsLead)}
        onOpenChange={(open) => {
          if (!open) setDetailsLead(null)
        }}
        onEdit={(lead) => setEditingLead(lead)}
      />
    </div>
  )
}
