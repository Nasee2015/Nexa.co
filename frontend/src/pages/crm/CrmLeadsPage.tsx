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
  MultiStatusFilter,
  PriorityBadge,
  StatusBadge,
  TableSearch,
  type DataTableColumn,
  type DataTableRowAction,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  CrmHeaderBar,
  LeadDeleteRequestModal,
  LeadFormModal,
  LeadKanbanBoard,
  ScheduleDemoModal,
  ScheduleFollowupModal,
} from "@/modules/crm";
import { changeWaytoneLeadStage, exportCrmLeadsToCsv } from "@/services";
import {
  WAYTONE_CRM_STAGE_NAMES,
  WAYTONE_SUGGESTED_SOURCE_NAMES,
  type CrmLeadRecord,
} from "@/types";
import {
  formatDate,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  hasCrmPermission,
  isLeadEligibleForLostStage,
  matchesLeadStatusFilter,
  normalizeErrorMessage,
  resolveLeadCanonicalStage,
  WAYTONE_CALL_OUTCOME_STATUSES,
  WAYTONE_THREE_STAGE_GROUPS,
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
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const navigate = useNavigate();

  const [viewMode, setViewMode] = React.useState<"list" | "kanban">("list");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [stageFilters, setStageFilters] = React.useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("");

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [editLead, setEditLead] = React.useState<CrmLeadRecord | null>(null);
  const [followupTarget, setFollowupTarget] = React.useState<CrmLeadRecord | null>(null);
  const [demoAssignTarget, setDemoAssignTarget] = React.useState<CrmLeadRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<CrmLeadRecord | null>(null);

  const availableMentors = React.useMemo(
    () =>
      roleOps.staffDirectory.filter(
        (s) => s.role === "demo_mentor" && s.accountStatus === "active",
      ),
    [roleOps.staffDirectory],
  );

  const meta = VIEW_HEADERS[presetView];
  const canExport = hasCrmPermission(workspace.roleKey, "export_leads");

  const presetScopedLeads = React.useMemo(() => {
    return workspace.leads.filter((lead) => {
      const isAlreadyAdmissionDone =
        resolveLeadCanonicalStage(lead) === "Already Admission Done";
      const isTelecallerView =
        presetView === "mine" || !hasCrmPermission(workspace.roleKey, "view_all_leads");

      // Hide "Already Admission Done" institute students from telecaller lead lists
      if (isTelecallerView && isAlreadyAdmissionDone) {
        return false;
      }

      if (
        isTelecallerView &&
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
        return (
          lead.status === "Converted" ||
          lead.status === "Won" ||
          stageLower === "admission" ||
          isAlreadyAdmissionDone
        );
      }
      if (presetView === "lost") {
        return lead.status === "Lost" || stageLower === "lost";
      }
      return true;
    });
  }, [presetView, workspace.currentUserId, workspace.leads, workspace.roleKey]);

  const stageFilterOptions = React.useMemo(() => {
    const items: Array<{ value: string; label: string }> = [
      ...WAYTONE_THREE_STAGE_GROUPS.map((g) => ({ value: `group:${g}`, label: g })),
      { value: "group:Vacation Data", label: "Vacation Data (3M Later)" },
      { value: "group:Won Stage", label: "Won Stage (Admission)" },
      { value: "group:Dead End Stage", label: "Dead End Stage" },
    ];
    const canonicalLower = new Set(WAYTONE_CRM_STAGE_NAMES.map((s) => s.toLowerCase()));
    const sorted = [...workspace.stages]
      .filter((s) => canonicalLower.has(s.name.trim().toLowerCase()))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const byLower = new Map(sorted.map((s) => [s.name.trim().toLowerCase(), s]));
    for (const s of sorted) {
      items.push({ value: s.id, label: formatLeadStatusOptionLabel(s.name) });
    }
    const seenLower = new Set(items.map((i) => i.label.trim().toLowerCase()));
    for (const canonical of WAYTONE_CRM_STAGE_NAMES) {
      if (!byLower.has(canonical.toLowerCase()) && !seenLower.has(canonical.toLowerCase())) {
        items.push({ value: `name:${canonical}`, label: formatLeadStatusOptionLabel(canonical) });
        seenLower.add(canonical.toLowerCase());
      }
    }
    for (const extra of WAYTONE_CALL_OUTCOME_STATUSES) {
      if (!seenLower.has(extra.toLowerCase())) {
        items.push({ value: `call_outcome:${extra}`, label: extra });
        seenLower.add(extra.toLowerCase());
      }
    }
    return items;
  }, [workspace.stages]);

  const sourceFilterOptions = React.useMemo(() => {
    const active = workspace.sources.filter((s) => s.isActive);
    const byLower = new Map(active.map((s) => [s.name.trim().toLowerCase(), s]));
    const items = active.map((s) => ({ value: s.id, label: s.name }));
    for (const suggested of WAYTONE_SUGGESTED_SOURCE_NAMES) {
      if (!byLower.has(suggested.toLowerCase())) {
        items.push({ value: `name:${suggested}`, label: suggested });
      }
    }
    return items;
  }, [workspace.sources]);

  const filteredLeads = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presetScopedLeads.filter((lead) => {
      const matchesSearch =
        !q ||
        lead.studentName.toLowerCase().includes(q) ||
        lead.parentName.toLowerCase().includes(q) ||
        lead.primaryPhone.includes(q) ||
        lead.courseInterested.toLowerCase().includes(q);
      const matchesStage =
        stageFilters.length === 0 ||
        stageFilters.some((sf) =>
          sf.startsWith("group:")
            ? matchesLeadStatusFilter(lead, [sf.slice("group:".length)])
            : sf.startsWith("call_outcome:")
              ? matchesLeadStatusFilter(lead, [sf.slice("call_outcome:".length)])
              : sf.startsWith("name:")
                ? matchesLeadStatusFilter(lead, [sf.slice(5)])
                : lead.stageId === sf,
        );
      const matchesSource =
        sourceFilter === "all" ||
        (sourceFilter.startsWith("name:")
          ? lead.sourceName.trim().toLowerCase() === sourceFilter.slice(5).trim().toLowerCase()
          : lead.sourceId === sourceFilter);
      const matchesDate = !dateFilter || lead.enquiryDate === dateFilter;
      return matchesSearch && matchesStage && matchesSource && matchesDate;
    });
  }, [dateFilter, presetScopedLeads, searchQuery, sourceFilter, stageFilters]);

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    stageFilters.length +
    (sourceFilter !== "all" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery("");
    setStageFilters([]);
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
    const targetStage = workspace.stages.find((s) => s.id === toStageId);
    const targetLower = (targetStage?.name ?? "").trim().toLowerCase();
    const targetLead = workspace.leads.find((l) => l.id === leadId) ?? null;
    if (
      (targetLower === "lost" || targetStage?.isLostStage) &&
      targetLead &&
      !isLeadEligibleForLostStage(targetLead)
    ) {
      toast.error(
        "Lost status is only allowed after the lead enters a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest).",
      );
      return;
    }
    if (
      targetLower === "demo booked" ||
      targetLower === "demo scheduled" ||
      targetLower === "to demo"
    ) {
      if (targetLead) {
        setDemoAssignTarget(targetLead);
        return;
      }
    }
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
      { label: "Assign Demo Mentor", onClick: (item) => setDemoAssignTarget(item) },
      { label: "Schedule Follow-up", onClick: (item) => setFollowupTarget(item) },
      {
        label: session?.role === "ceo" ? "Delete Permanently" : "Request Delete",
        destructive: true,
        onClick: (item) => setDeleteTarget(item),
      },
    ],
    [navigate, session?.role],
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
          <div className="min-w-0 space-y-4">
            <AdvancedFilterPanel activeFilterCount={activeFilterCount} onReset={resetFilters}>
              <div className="min-w-0 space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Search</span>
                <TableSearch
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder="Name, phone, or course..."
                />
              </div>
              <div className="min-w-0 space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Lead Status</span>
                <MultiStatusFilter
                  id="crm-leads-status-multi-filter"
                  label="Lead Status"
                  placeholder="All Lead Statuses"
                  value={stageFilters}
                  onChange={setStageFilters}
                  options={stageFilterOptions}
                />
              </div>
              <CategoryFilter
                label="Lead Source"
                allLabel="All Sources"
                value={sourceFilter}
                onChange={setSourceFilter}
                options={sourceFilterOptions}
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
              emptyDescription="Create a lead using 'Add New Lead' or upload a spreadsheet via Bulk Upload."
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

      <LeadDeleteRequestModal
        lead={deleteTarget}
        companyId={workspace.companyId}
        userRole={session?.role}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onCompleted={() => refresh()}
      />

      <ScheduleDemoModal
        lead={demoAssignTarget}
        companyId={workspace.companyId}
        mentors={availableMentors}
        onOpenChange={(open) => !open && setDemoAssignTarget(null)}
        onScheduled={() => {
          refresh();
          roleOps.refresh();
        }}
      />
    </div>
  );
};
