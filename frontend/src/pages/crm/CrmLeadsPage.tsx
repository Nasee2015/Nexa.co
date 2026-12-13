import * as React from "react";
import { Download, Kanban, List } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AdvancedFilterPanel,
  Button,
  CategoryFilter,
  DataTable,
  DateFilter,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
  StatusFilter,
  TableSearch,
  type DataTableColumn,
  type DataTableRowAction,
} from "@/components";
import { toast, useCrmWorkspace } from "@/hooks";
import {
  CrmHeaderBar,
  LeadFormModal,
  LeadKanbanBoard,
  ScheduleFollowupModal,
} from "@/modules/crm";
import { changeWaytoneLeadStage, exportCrmLeadsToCsv } from "@/services";
import type { CrmLeadRecord } from "@/types";
import {
  formatDate,
  formatPhoneNumber,
  hasCrmPermission,
  normalizeErrorMessage,
} from "@/utils";

export type CrmLeadsPresetView = "all" | "mine" | "demo" | "converted" | "lost";

export interface CrmLeadsPageProps {
  presetView?: CrmLeadsPresetView;
}

const VIEW_HEADERS: Record<
  CrmLeadsPresetView,
  { title: string; breadcrumb: string; description: string }
> = {
  all: {
    title: "All Leads",
    breadcrumb: "All Leads",
    description: "Complete enquiry directory and interactive 8-stage pipeline for Waytone.",
  },
  mine: {
    title: "My Leads",
    breadcrumb: "My Leads",
    description: "Leads specifically assigned to your user account.",
  },
  demo: {
    title: "Demo Bookings",
    breadcrumb: "Demo Bookings",
    description: "Leads currently in Demo Booked or Demo Completed stages.",
  },
  converted: {
    title: "Converted Leads",
    breadcrumb: "Converted Leads",
    description: "Enquiries converted safely into student admissions.",
  },
  lost: {
    title: "Lost Leads",
    breadcrumb: "Lost Leads",
    description: "Closed enquiries marked as Lost with recorded loss reasons.",
  },
};

export const CrmLeadsPage: React.FC<CrmLeadsPageProps> = ({ presetView = "all" }) => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = React.useState<"list" | "kanban">("list");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [stageFilter, setStageFilter] = React.useState("all");
  const [sourceFilter, setSourceFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("");

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [editLead, setEditLead] = React.useState<CrmLeadRecord | null>(null);
  const [followupTarget, setFollowupTarget] = React.useState<CrmLeadRecord | null>(null);

  const meta = VIEW_HEADERS[presetView];
  const canExport = hasCrmPermission(workspace.roleKey, "export_leads");

  const presetScopedLeads = React.useMemo(() => {
    return workspace.leads.filter((lead) => {
      if (
        (presetView === "mine" ||
          !hasCrmPermission(workspace.roleKey, "view_all_leads")) &&
        workspace.currentUserId &&
        lead.assignedTo !== workspace.currentUserId
      ) {
        return false;
      }

      const stageLower = lead.stageName.toLowerCase();
      if (presetView === "demo") {
        return stageLower === "demo booked" || stageLower === "demo completed";
      }
      if (presetView === "converted") {
        return lead.status === "Converted" || lead.status === "Won" || stageLower === "admission";
      }
      if (presetView === "lost") {
        return lead.status === "Lost" || stageLower === "lost";
      }
      return true;
    });
  }, [presetView, workspace.currentUserId, workspace.leads, workspace.roleKey]);

  const filteredLeads = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presetScopedLeads.filter((lead) => {
      const matchesSearch =
        !q ||
        lead.studentName.toLowerCase().includes(q) ||
        lead.parentName.toLowerCase().includes(q) ||
        lead.primaryPhone.includes(q) ||
        lead.courseInterested.toLowerCase().includes(q);
      const matchesStage = stageFilter === "all" || lead.stageId === stageFilter;
      const matchesSource = sourceFilter === "all" || lead.sourceId === sourceFilter;
      const matchesDate = !dateFilter || lead.enquiryDate === dateFilter;
      return matchesSearch && matchesStage && matchesSource && matchesDate;
    });
  }, [dateFilter, presetScopedLeads, searchQuery, sourceFilter, stageFilter]);

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (stageFilter !== "all" ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery("");
    setStageFilter("all");
    setSourceFilter("all");
    setDateFilter("");
  };

  const handleExportCsv = () => {
    try {
      const csv = exportCrmLeadsToCsv(workspace.roleKey, filteredLeads);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `waytone-crm-${presetView}-leads.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${filteredLeads.length} leads`);
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  const handleMoveStage = async (leadId: string, toStageId: string) => {
    if (!workspace.companyId) return;
    try {
      await changeWaytoneLeadStage(workspace.companyId, leadId, toStageId, "Updated in CRM pipeline");
      toast.success("Stage updated cleanly");
      refresh();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  const columns = React.useMemo<DataTableColumn<CrmLeadRecord>[]>(
    () => [
      {
        key: "studentName",
        header: "Student / Lead",
        sortable: true,
        sortValue: (row) => row.studentName || row.leadName,
        hideable: false,
        cell: (row) => (
          <div className="space-y-0.5">
            <Link
              to={`/crm/leads/${row.id}`}
              className="font-medium text-primary hover:underline"
            >
              {row.studentName || row.leadName}
            </Link>
            <div className="text-xs text-muted-foreground">Parent: {row.parentName}</div>
          </div>
        ),
      },
      {
        key: "phone",
        header: "Phone",
        cell: (row) => (
          <span className="font-mono text-xs">{formatPhoneNumber(row.primaryPhone)}</span>
        ),
      },
      {
        key: "courseInterested",
        header: "Course",
        sortable: true,
        sortValue: (row) => row.courseInterested,
        cell: (row) => row.courseInterested || "—",
      },
      {
        key: "stageName",
        header: "Stage",
        sortable: true,
        sortValue: (row) => row.stageName,
        cell: (row) => <StatusBadge status={row.stageName} />,
      },
      {
        key: "priority",
        header: "Priority",
        cell: (row) => <PriorityBadge priority={row.priority} />,
      },
      {
        key: "assignedToName",
        header: "Assigned To",
        cell: (row) => row.assignedToName,
      },
      {
        key: "nextFollowupDate",
        header: "Next Follow-up",
        sortable: true,
        sortValue: (row) => row.nextFollowupDate,
        cell: (row) => formatDate(row.nextFollowupDate),
      },
    ],
    [],
  );

  const rowActions = React.useCallback(
    (): DataTableRowAction<CrmLeadRecord>[] => [
      { label: "View Lead Details", onClick: (item) => navigate(`/crm/leads/${item.id}`) },
      { label: "Edit Lead", onClick: (item) => setEditLead(item) },
      { label: "Schedule Follow-up", onClick: (item) => setFollowupTarget(item) },
    ],
    [navigate],
  );

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title={meta.title}
        description={meta.description}
        breadcrumbLabel={meta.breadcrumb}
        workspace={workspace}
        onAddLeadClick={() => setIsAddOpen(true)}
        extraActions={
          <div className="flex items-center gap-1.5">
            {canExport && filteredLeads.length > 0 ? (
              <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </Button>
            ) : null}
            <Button
              type="button"
              variant={viewMode === "list" ? "default" : "outline"}
              size="sm"
              onClick={() => setViewMode("list")}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === "kanban" ? "default" : "outline"}
              size="sm"
              onClick={() => setViewMode("kanban")}
            >
              <Kanban className="h-4 w-4" aria-hidden="true" />
              Kanban
            </Button>
          </div>
        }
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading CRM leads..." rows={5} /> : null}

      {!isLoading && !error ? (
        viewMode === "kanban" ? (
          <LeadKanbanBoard
            leads={filteredLeads}
            stages={workspace.stages}
            employees={workspace.employees}
            sources={workspace.sources}
            courses={workspace.courses}
            onMoveStage={handleMoveStage}
          />
        ) : (
          <div className="space-y-4">
            <AdvancedFilterPanel activeFilterCount={activeFilterCount} onReset={resetFilters}>
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Search</span>
                <TableSearch
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder="Name, phone, or course..."
                />
              </div>
              <StatusFilter
                label="Stage"
                allLabel="All Stages"
                value={stageFilter}
                onChange={setStageFilter}
                options={workspace.stages.map((s) => ({ value: s.id, label: s.name }))}
              />
              <CategoryFilter
                label="Lead Source"
                allLabel="All Sources"
                value={sourceFilter}
                onChange={setSourceFilter}
                options={workspace.sources.map((s) => ({ value: s.id, label: s.name }))}
              />
              <DateFilter
                label="Enquiry Date"
                value={dateFilter}
                onChange={setDateFilter}
              />
            </AdvancedFilterPanel>

            <DataTable
              data={filteredLeads}
              columns={columns}
              getRowKey={(row) => row.id}
              columnVisibilityToggle
              rowActions={rowActions}
              pageSize={10}
              emptyTitle={`No leads in ${meta.title}`}
              emptyDescription="Create a lead using '+ Add New Lead' or upload a spreadsheet via Bulk Upload."
            />
          </div>
        )
      ) : null}

      <LeadFormModal
        open={isAddOpen || editLead !== null}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false);
            setEditLead(null);
          }
        }}
        mode={editLead ? "edit" : "add"}
        companyId={workspace.companyId}
        initialLead={editLead}
        existingLeads={workspace.leads}
        stages={workspace.stages}
        sources={workspace.sources}
        employees={workspace.employees}
        courses={workspace.courses}
        onSaved={() => refresh()}
      />

      {followupTarget ? (
        <ScheduleFollowupModal
          open={followupTarget !== null}
          onOpenChange={(open) => {
            if (!open) setFollowupTarget(null);
          }}
          companyId={workspace.companyId}
          leadId={followupTarget.id}
          leadName={followupTarget.studentName || followupTarget.leadName}
          defaultAssigneeId={followupTarget.assignedTo}
          employees={workspace.employees}
          onSaved={() => refresh()}
        />
      ) : null}
    </div>
  );
};
