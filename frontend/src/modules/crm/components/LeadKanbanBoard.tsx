import * as React from "react";
import { Calendar, Phone, User } from "lucide-react";
import { Link } from "react-router-dom";
import {
  AdvancedFilterPanel,
  Badge,
  Card,
  CardContent,
  CategoryFilter,
  DateFilter,
  EmptyState,
  PriorityBadge,
  Select,
  StatusBadge,
} from "@/components";
import { toast } from "@/hooks";
import type {
  CrmEmployeeOption,
  CrmLeadRecord,
  CrmLeadSource,
  CrmPipelineStage,
} from "@/types";
import { WAYTONE_CRM_STAGE_NAMES, WAYTONE_SUGGESTED_SOURCE_NAMES } from "@/types";
import { cn, formatDate, formatPhoneNumber, isLeadEligibleForLostStage } from "@/utils";

export interface LeadKanbanBoardProps {
  leads: readonly CrmLeadRecord[];
  stages: readonly CrmPipelineStage[];
  employees: readonly CrmEmployeeOption[];
  sources: readonly CrmLeadSource[];
  courses: readonly string[];
  onMoveStage: (leadId: string, toStageId: string) => Promise<void>;
}

export const LeadKanbanBoard: React.FC<LeadKanbanBoardProps> = ({
  leads,
  stages,
  employees,
  sources,
  courses,
  onMoveStage,
}) => {
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [courseFilter, setCourseFilter] = React.useState("all");
  const [sourceFilter, setSourceFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("");
  const [draggedLeadId, setDraggedLeadId] = React.useState<string | null>(null);
  const [hoverStageId, setHoverStageId] = React.useState<string | null>(null);
  const [movingLeadId, setMovingLeadId] = React.useState<string | null>(null);

  const resolvedStages = React.useMemo(() => {
    const canonicalLower = new Set(WAYTONE_CRM_STAGE_NAMES.map((s) => s.toLowerCase()));
    const filteredDbStages = stages
      .filter((s) => canonicalLower.has(s.name.trim().toLowerCase()))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (filteredDbStages.length > 0) {
      return filteredDbStages;
    }
    return WAYTONE_CRM_STAGE_NAMES.map((name, idx) => ({
      id: `stage-${idx + 1}`,
      companyId: "",
      pipelineId: "",
      name,
      color: "#2563EB",
      probability: 0,
      sortOrder: idx + 1,
      isWonStage: name === "Admission",
      isLostStage: name === "Lost",
    }));
  }, [stages]);

  const sourceFilterOptions = React.useMemo(() => {
    const active = sources.filter((s) => s.isActive);
    const byLower = new Map(active.map((s) => [s.name.trim().toLowerCase(), s]));
    const items = active.map((s) => ({ value: s.id, label: s.name }));
    for (const suggested of WAYTONE_SUGGESTED_SOURCE_NAMES) {
      if (!byLower.has(suggested.toLowerCase())) {
        items.push({ value: `name:${suggested}`, label: suggested });
      }
    }
    return items;
  }, [sources]);

  const filteredLeads = React.useMemo(() => {
    return leads.filter((lead) => {
      if (employeeFilter !== "all" && lead.assignedTo !== employeeFilter) {
        return false;
      }
      if (courseFilter !== "all" && lead.courseInterested !== courseFilter) {
        return false;
      }
      if (
        sourceFilter !== "all" &&
        (sourceFilter.startsWith("name:")
          ? lead.sourceName.trim().toLowerCase() !== sourceFilter.slice(5).trim().toLowerCase()
          : lead.sourceId !== sourceFilter)
      ) {
        return false;
      }
      if (dateFilter && lead.enquiryDate !== dateFilter) {
        return false;
      }
      return true;
    });
  }, [courseFilter, dateFilter, employeeFilter, leads, sourceFilter]);

  const activeFilterCount =
    (employeeFilter !== "all" ? 1 : 0) +
    (courseFilter !== "all" ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setEmployeeFilter("all");
    setCourseFilter("all");
    setSourceFilter("all");
    setDateFilter("");
  };

  const handleStageDrop = async (targetStageId: string) => {
    setHoverStageId(null);
    if (!draggedLeadId || stages.length === 0) {
      return;
    }
    const lead = leads.find((item) => item.id === draggedLeadId);
    setDraggedLeadId(null);
    if (!lead || lead.stageId === targetStageId) {
      return;
    }
    const targetStage = resolvedStages.find((item) => item.id === targetStageId);
    if (
      targetStage &&
      (targetStage.isLostStage || targetStage.name.trim().toLowerCase() === "lost") &&
      !isLeadEligibleForLostStage(lead)
    ) {
      toast.error(
        "Lost status is only allowed after the lead enters a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest).",
      );
      return;
    }
    setMovingLeadId(lead.id);
    try {
      await onMoveStage(lead.id, targetStageId);
    } finally {
      setMovingLeadId(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdvancedFilterPanel
        title="Pipeline Filters"
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
      >
        <CategoryFilter
          id="kanban-employee-filter"
          label="Employee"
          allLabel="All Employees"
          value={employeeFilter}
          onChange={setEmployeeFilter}
          options={employees.map((e) => ({ value: e.userId, label: e.fullName }))}
        />
        <CategoryFilter
          id="kanban-course-filter"
          label="Course"
          allLabel="All Courses"
          value={courseFilter}
          onChange={setCourseFilter}
          options={courses.map((c) => ({ value: c, label: c }))}
        />
        <CategoryFilter
          id="kanban-source-filter"
          label="Lead Source"
          allLabel="All Sources"
          value={sourceFilter}
          onChange={setSourceFilter}
          options={sourceFilterOptions}
        />
        <DateFilter
          id="kanban-date-filter"
          label="Enquiry Date"
          value={dateFilter}
          onChange={setDateFilter}
        />
      </AdvancedFilterPanel>

      <div className="flex gap-3 overflow-x-auto pb-3">
        {resolvedStages.map((stage) => {
          const stageLeads = filteredLeads.filter(
            (lead) =>
              lead.stageId === stage.id ||
              lead.stageName.toLowerCase() === stage.name.toLowerCase(),
          );
          const isDropActive = hoverStageId === stage.id;

          return (
            <section
              key={stage.id}
              aria-label={`${stage.name} pipeline column`}
              onDragOver={(event) => {
                event.preventDefault();
                if (stages.length > 0) {
                  setHoverStageId(stage.id);
                }
              }}
              onDragLeave={() => setHoverStageId(null)}
              onDrop={(event) => {
                event.preventDefault();
                void handleStageDrop(stage.id);
              }}
              className={cn(
                "flex min-h-[340px] w-72 shrink-0 flex-col rounded-lg border border-border bg-secondary/60 p-3 transition-colors",
                isDropActive && "border-primary bg-secondary",
              )}
            >
              <header className="mb-3 flex items-center justify-between gap-2 border-b border-border/80 pb-2">
                <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-foreground">
                  {stage.name}
                </h3>
                <Badge variant={stage.isWonStage ? "success" : stage.isLostStage ? "destructive" : "secondary"}>
                  {stageLeads.length}
                </Badge>
              </header>

              <div className="flex flex-1 flex-col gap-2.5">
                {stageLeads.length === 0 ? (
                  <EmptyState
                    title="No Leads"
                    description="Leads in this stage will appear here."
                    className="flex-1 border-border/70 bg-card/50 py-6"
                  />
                ) : (
                  stageLeads.map((lead) => (
                    <Card
                      key={lead.id}
                      draggable={stages.length > 0 && movingLeadId !== lead.id}
                      onDragStart={() => setDraggedLeadId(lead.id)}
                      onDragEnd={() => {
                        setDraggedLeadId(null);
                        setHoverStageId(null);
                      }}
                      className={cn(
                        "cursor-grab border-border bg-card shadow-none transition-colors hover:border-primary/50",
                        movingLeadId === lead.id && "opacity-60",
                      )}
                    >
                      <CardContent className="space-y-2.5 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/crm/leads/${lead.id}`}
                            className="min-w-0 flex-1 text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {lead.studentName || lead.leadName}
                          </Link>
                          <PriorityBadge priority={lead.priority} />
                        </div>

                        <div className="space-y-1 text-xs text-muted-foreground">
                          <p className="truncate font-medium text-foreground/85">
                            Parent: {lead.parentName}
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                            <span>{formatPhoneNumber(lead.primaryPhone)}</span>
                          </p>
                          {lead.courseInterested ? (
                            <p className="truncate">Course: {lead.courseInterested}</p>
                          ) : null}
                          <p className="flex items-center gap-1.5">
                            <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{lead.assignedToName}</span>
                          </p>
                          {lead.nextFollowupDate ? (
                            <p className="flex items-center gap-1.5">
                              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Follow-up: {formatDate(lead.nextFollowupDate)}</span>
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                          <StatusBadge status={lead.status} />
                          {stages.length > 0 ? (
                            <Select
                              aria-label={`Change stage for ${lead.studentName || lead.leadName}`}
                              value={lead.stageId}
                              disabled={movingLeadId === lead.id}
                              onChange={(event) => {
                                void onMoveStage(lead.id, event.target.value);
                              }}
                              options={resolvedStages.map((s) => ({
                                value: s.id,
                                label: s.name,
                              }))}
                              className="h-7 w-32 text-[11px]"
                            />
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
