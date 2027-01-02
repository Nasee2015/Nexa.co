import * as React from "react";
import {
  CheckCircle2,
  Database,
  Lock,
  Plus,
  ShieldCheck,
  Sliders,
  Unlock,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmationAlert,
  DataTable,
  ErrorMessage,
  ErrorState,
  LoadingState,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RecordFormModal,
  SearchInput,
  StatusBadge,
  Switch,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import { CrmHeaderBar } from "@/modules/crm";
import {
  bulkUpdateDataSourceAccess,
  saveDataSourceAccess,
  toggleWaytoneLeadSource,
  upsertWaytoneLeadSource,
} from "@/services";
import type { CrmDataSourceSummaryRow, CrmLeadSource } from "@/types";
import {
  formatDate,
  hasCrmPermission,
  normalizeErrorMessage,
  summarizeDataSourcesForCeo,
} from "@/utils";

type SourceFilterTab = "all" | "locked" | "unlocked" | "active" | "inactive";

export const CrmDataSourcesPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [filterTab, setFilterTab] = React.useState<SourceFilterTab>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedSourceIds, setSelectedSourceIds] = React.useState<string[]>([]);
  const [savingSourceId, setSavingSourceId] = React.useState<string | null>(null);

  // Manage Access Modal state (single or bulk)
  const [accessModalMode, setAccessModalMode] = React.useState<"single" | "bulk" | null>(null);
  const [editingRow, setEditingRow] = React.useState<CrmDataSourceSummaryRow | null>(null);
  const [draftIsLocked, setDraftIsLocked] = React.useState(false);
  const [draftAllowedUserIds, setDraftAllowedUserIds] = React.useState<string[]>([]);
  const [staffSearchQuery, setStaffSearchQuery] = React.useState("");
  const [accessError, setAccessError] = React.useState<string | null>(null);
  const [isSavingAccess, setIsSavingAccess] = React.useState(false);

  // Quick Add / Edit Source Modal
  const [sourceFormOpen, setSourceFormOpen] = React.useState(false);
  const [editingSourceMeta, setEditingSourceMeta] = React.useState<CrmLeadSource | null>(null);
  const [sourceNameInput, setSourceNameInput] = React.useState("");
  const [sourceFormError, setSourceFormError] = React.useState<string | null>(null);

  const isCeoAdmin =
    session?.role === "ceo" ||
    workspace.roleKey === "company_ceo" ||
    workspace.roleKey === "super_admin" ||
    hasCrmPermission(workspace.roleKey, "manage_sources");

  const telecallerDirectory = React.useMemo(() => {
    const fromStaff = roleOps.staffDirectory
      .filter((s) => s.accountStatus === "active" && s.role === "academic_counsellor")
      .map((s) => ({ userId: s.userId, fullName: s.fullName, email: s.email }));
    if (fromStaff.length > 0) {
      return [...fromStaff].sort((a, b) => a.fullName.localeCompare(b.fullName));
    }
    return workspace.employees
      .filter((e) => !e.designation.toLowerCase().includes("mentor"))
      .map((e) => ({ userId: e.userId, fullName: e.fullName, email: e.designation }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [roleOps.staffDirectory, workspace.employees]);

  const telecallerNameById = React.useMemo(
    () => new Map(telecallerDirectory.map((t) => [t.userId, t.fullName])),
    [telecallerDirectory],
  );

  const sourceRows = React.useMemo(
    () =>
      summarizeDataSourcesForCeo({
        sources: workspace.sources,
        leads: workspace.leads,
      }),
    [workspace.leads, workspace.sources],
  );

  const lockedCount = React.useMemo(
    () => sourceRows.filter((r) => r.isLocked).length,
    [sourceRows],
  );
  const unlockedCount = sourceRows.length - lockedCount;
  const activeCount = React.useMemo(
    () => sourceRows.filter((r) => r.source.isActive).length,
    [sourceRows],
  );
  const inactiveCount = sourceRows.length - activeCount;
  const totalLeadsAcrossSources = React.useMemo(
    () => sourceRows.reduce((sum, r) => sum + r.totalLeads, 0),
    [sourceRows],
  );

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceRows.filter((row) => {
      if (filterTab === "locked" && !row.isLocked) return false;
      if (filterTab === "unlocked" && row.isLocked) return false;
      if (filterTab === "active" && !row.source.isActive) return false;
      if (filterTab === "inactive" && row.source.isActive) return false;

      if (!q) return true;
      const assignedNames = row.allowedUserIds
        .map((id) => telecallerNameById.get(id) ?? "")
        .join(" ");
      return `${row.source.name} ${assignedNames}`.toLowerCase().includes(q);
    });
  }, [filterTab, searchQuery, sourceRows, telecallerNameById]);

  const filteredTelecallersForModal = React.useMemo(() => {
    const q = staffSearchQuery.trim().toLowerCase();
    if (!q) return telecallerDirectory;
    return telecallerDirectory.filter((t) =>
      `${t.fullName} ${t.email}`.toLowerCase().includes(q),
    );
  }, [staffSearchQuery, telecallerDirectory]);

  const openManageSingleSource = (row: CrmDataSourceSummaryRow) => {
    setAccessModalMode("single");
    setEditingRow(row);
    setDraftIsLocked(row.isLocked);
    setDraftAllowedUserIds([...row.allowedUserIds]);
    setStaffSearchQuery("");
    setAccessError(null);
  };

  const openManageBulkSources = () => {
    if (selectedSourceIds.length === 0) return;
    setAccessModalMode("bulk");
    setEditingRow(null);
    setDraftIsLocked(true);
    setDraftAllowedUserIds([]);
    setStaffSearchQuery("");
    setAccessError(null);
  };

  const toggleDraftTelecaller = (userId: string) => {
    setDraftIsLocked(true);
    setDraftAllowedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSaveAccessModal = async () => {
    if (!workspace.companyId || isSavingAccess) return;
    setIsSavingAccess(true);
    setAccessError(null);
    try {
      if (accessModalMode === "single" && editingRow) {
        await saveDataSourceAccess({
          companyId: workspace.companyId,
          sourceId: editingRow.source.id,
          isLocked: draftIsLocked,
          allowedUserIds: draftIsLocked ? draftAllowedUserIds : [],
        });
        toast.success(
          draftIsLocked
            ? `Locked "${editingRow.source.name}" (${draftAllowedUserIds.length} telecaller(s) allowed)`
            : `Unlocked "${editingRow.source.name}" for all telecallers`,
        );
      } else if (accessModalMode === "bulk" && selectedSourceIds.length > 0) {
        await bulkUpdateDataSourceAccess({
          companyId: workspace.companyId,
          sourceIds: selectedSourceIds,
          isLocked: draftIsLocked,
          allowedUserIds: draftIsLocked ? draftAllowedUserIds : [],
        });
        toast.success(
          draftIsLocked
            ? `Updated permissions across ${selectedSourceIds.length} selected Data Source(s)`
            : `Unlocked ${selectedSourceIds.length} selected Data Source(s)`,
        );
        setSelectedSourceIds([]);
      }
      setAccessModalMode(null);
      setEditingRow(null);
      refresh();
    } catch (err) {
      setAccessError(
        normalizeErrorMessage(err, "Unable to save Data Source access permissions."),
      );
    } finally {
      setIsSavingAccess(false);
    }
  };

  const handleQuickLockToggle = async (row: CrmDataSourceSummaryRow) => {
    if (!workspace.companyId || savingSourceId) return;
    const nextLocked = !row.isLocked;
    setSavingSourceId(row.source.id);
    try {
      await saveDataSourceAccess({
        companyId: workspace.companyId,
        sourceId: row.source.id,
        isLocked: nextLocked,
        allowedUserIds: row.allowedUserIds,
      });
      toast.success(
        nextLocked
          ? `"${row.source.name}" locked (${row.allowedUserIds.length} assigned telecaller(s))`
          : `"${row.source.name}" unlocked for all telecallers`,
      );
      refresh();
    } catch (err) {
      toast.error(normalizeErrorMessage(err, "Failed to update lock status."));
    } finally {
      setSavingSourceId(null);
    }
  };

  const handleBulkQuickLock = async (lock: boolean) => {
    if (!workspace.companyId || selectedSourceIds.length === 0) return;
    try {
      await bulkUpdateDataSourceAccess({
        companyId: workspace.companyId,
        sourceIds: selectedSourceIds,
        isLocked: lock,
        allowedUserIds: null,
      });
      toast.success(
        lock
          ? `Locked ${selectedSourceIds.length} Data Source(s) without removing existing assignments`
          : `Unlocked ${selectedSourceIds.length} Data Source(s)`,
      );
      setSelectedSourceIds([]);
      refresh();
    } catch (err) {
      toast.error(normalizeErrorMessage(err, "Bulk permission update failed."));
    }
  };

  const handleToggleRowSelection = (sourceId: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId],
    );
  };

  const handleSaveSourceMeta = async () => {
    if (!sourceNameInput.trim()) {
      setSourceFormError("Source name is required.");
      return;
    }
    if (!workspace.companyId) {
      setSourceFormError("Active workspace is required.");
      return;
    }
    try {
      await upsertWaytoneLeadSource(
        workspace.companyId,
        sourceNameInput.trim(),
        editingSourceMeta?.id,
      );
      toast.success(editingSourceMeta ? "Data Source renamed" : "New Data Source added");
      setSourceFormOpen(false);
      setEditingSourceMeta(null);
      setSourceNameInput("");
      refresh();
    } catch (err) {
      setSourceFormError(normalizeErrorMessage(err, "Unable to save Data Source."));
    }
  };

  const allFilteredSelected =
    filteredRows.length > 0 &&
    filteredRows.every((row) => selectedSourceIds.includes(row.source.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const visibleSet = new Set(filteredRows.map((r) => r.source.id));
      setSelectedSourceIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([
        ...selectedSourceIds,
        ...filteredRows.map((r) => r.source.id),
      ]);
      setSelectedSourceIds(Array.from(merged));
    }
  };

  const columns: DataTableColumn<CrmDataSourceSummaryRow>[] = [
    {
      key: "select",
      header: "Select",
      cell: (row) => (
        <Checkbox
          checked={selectedSourceIds.includes(row.source.id)}
          aria-label={`Select ${row.source.name}`}
          onCheckedChange={() => handleToggleRowSelection(row.source.id)}
        />
      ),
    },
    {
      key: "sourceName",
      header: "Source Name",
      cell: (row) => (
        <div>
          <p className="font-semibold text-foreground">{row.source.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.unassignedLeads} unassigned · {row.assignedLeads} assigned
            {row.batchProtectedCount > 0
              ? ` · ${row.batchProtectedCount} batch-protected`
              : ""}
          </p>
        </div>
      ),
    },
    {
      key: "totalLeads",
      header: "Total Leads",
      cell: (row) => (
        <span className="inline-flex rounded-md border border-border bg-secondary/40 px-2.5 py-0.5 text-xs font-bold text-foreground tabular-nums">
          {row.totalLeads}
        </span>
      ),
    },
    {
      key: "status",
      header: "Source Status",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge
            status={row.source.isActive ? "active" : "inactive"}
            label={row.source.isActive ? "Active" : "Inactive"}
          />
          {isCeoAdmin && workspace.companyId ? (
            <Switch
              checked={row.source.isActive}
              aria-label={`Toggle ${row.source.name} active status`}
              onCheckedChange={(checked) => {
                if (!workspace.companyId) return;
                void toggleWaytoneLeadSource(workspace.companyId, row.source.id, checked)
                  .then(() => {
                    toast.success(`${row.source.name} marked ${checked ? "Active" : "Inactive"}`);
                    refresh();
                  })
                  .catch((err) => toast.error(normalizeErrorMessage(err)));
              }}
            />
          ) : null}
        </div>
      ),
    },
    {
      key: "accessStatus",
      header: "Access Control",
      cell: (row) =>
        row.isLocked ? (
          <Badge className="inline-flex items-center gap-1 border-amber-300 bg-amber-50 text-amber-800 text-[11px]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Locked
          </Badge>
        ) : (
          <Badge className="inline-flex items-center gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
            <Unlock className="h-3 w-3" aria-hidden="true" />
            Unlocked
          </Badge>
        ),
    },
    {
      key: "assignedUsers",
      header: "Assigned Telecallers",
      cell: (row) => {
        if (!row.isLocked) {
          return (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              All Telecallers Allowed
            </span>
          );
        }
        if (row.allowedUserIds.length === 0) {
          return (
            <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
              0 Assigned (All Telecallers Restricted)
            </span>
          );
        }
        const names = row.allowedUserIds
          .map((uid) => telecallerNameById.get(uid) ?? "Telecaller")
          .sort((a, b) => a.localeCompare(b));
        return (
          <div className="flex flex-wrap items-center gap-1">
            {names.slice(0, 3).map((name, idx) => (
              <Badge
                key={`${row.source.id}-${idx}`}
                className="border-primary/25 bg-blue-50 text-primary text-[11px]"
              >
                {name}
              </Badge>
            ))}
            {names.length > 3 ? (
              <Badge variant="outline" className="text-[11px]">
                +{names.length - 3} more
              </Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Permissions",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={savingSourceId === row.source.id}
            onClick={() => void handleQuickLockToggle(row)}
            className="h-8 gap-1 text-xs"
            title={row.isLocked ? "Unlock this Data Source" : "Lock this Data Source"}
          >
            {row.isLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Unlock
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Lock
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openManageSingleSource(row)}
            className="h-8 gap-1 text-xs"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Manage Access
          </Button>
        </div>
      ),
    },
  ];

  const isInitialLoading =
    isLoading && workspace.sources.length === 0 && !workspace.schemaReady;

  if (!isCeoAdmin && !isLoading) {
    return (
      <ConfirmationAlert
        tone="warning"
        title="CEO Authorization Required"
        description="Only the CEO or authorized administrators can manage CRM Data Sources and telecaller access locking."
      />
    );
  }

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="Data Sources"
        description="Manage CRM Lead Sources, Lock / Unlock access, and control exactly which telecallers can view and access each Source."
        breadcrumbLabel="Data Sources"
        workspace={workspace}
        extraActions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingSourceMeta(null);
              setSourceNameInput("");
              setSourceFormError(null);
              setSourceFormOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Data Source
          </Button>
        }
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isInitialLoading ? <LoadingState label="Loading Data Sources..." rows={5} /> : null}

      {!isInitialLoading && !error ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card
              className={
                filterTab === "all"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setFilterTab("all")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">Total Sources</p>
                  <Database className="h-4 w-4 text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-foreground">{sourceRows.length}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {activeCount} active · {inactiveCount} inactive
                </p>
              </CardContent>
            </Card>

            <Card
              className="cursor-pointer hover:border-primary/40"
              onClick={() => setFilterTab("all")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">Total Source Leads</p>
                  <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-primary">
                  {totalLeadsAcrossSources}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Across all CRM sources
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                filterTab === "locked"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setFilterTab("locked")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">Locked Sources</p>
                  <Lock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-amber-700">{lockedCount}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Restricted to selected telecallers
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                filterTab === "unlocked"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setFilterTab("unlocked")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">Unlocked Sources</p>
                  <Unlock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{unlockedCount}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Open to all telecallers
                </p>
              </CardContent>
            </Card>
          </div>

          {selectedSourceIds.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-blue-50/60 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{selectedSourceIds.length} Data Source(s) selected for bulk action</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleBulkQuickLock(true)}
                  className="h-8 gap-1.5 bg-white text-xs"
                >
                  <Lock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  Lock Selected
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleBulkQuickLock(false)}
                  className="h-8 gap-1.5 bg-white text-xs"
                >
                  <Unlock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Unlock Selected
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={openManageBulkSources}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Assign Telecallers ({selectedSourceIds.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedSourceIds([])}
                  className="h-8 text-xs"
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader className="border-b border-border/80 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle className="text-base">All CRM Data Sources</CardTitle>
                  <CardDescription>
                    Lock or unlock any Source and choose exactly which telecallers can access it. Existing lead assignments remain untouched.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${sourceRows.length})` },
                      { key: "locked", label: `Locked (${lockedCount})` },
                      { key: "unlocked", label: `Unlocked (${unlockedCount})` },
                      { key: "active", label: `Active (${activeCount})` },
                      { key: "inactive", label: `Inactive (${inactiveCount})` },
                    ] as Array<{ key: SourceFilterTab; label: string }>
                  ).map((tab) => (
                    <Button
                      key={tab.key}
                      type="button"
                      size="sm"
                      variant={filterTab === tab.key ? "default" : "outline"}
                      onClick={() => setFilterTab(tab.key)}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <SearchInput
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder="Search source name or assigned telecaller..."
                  containerClassName="sm:max-w-sm"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={toggleSelectAllFiltered}
                  disabled={filteredRows.length === 0}
                >
                  {allFilteredSelected ? "Unselect Visible" : `Select All Visible (${filteredRows.length})`}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="pt-4">
              <DataTable
                data={filteredRows}
                columns={columns}
                getRowKey={(row) => row.source.id}
                pageSize={12}
                emptyTitle="No Data Sources Match"
                emptyDescription="Try clearing filters or add a new Data Source."
              />
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* Manage Access Modal (Single Source Details OR Bulk Multi-Source Permission Update) */}
      <Modal
        open={accessModalMode !== null}
        onOpenChange={(open) => {
          if (!open && !isSavingAccess) {
            setAccessModalMode(null);
            setEditingRow(null);
          }
        }}
      >
        <ModalContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              {accessModalMode === "single" && editingRow
                ? `Manage Access · ${editingRow.source.name}`
                : `Bulk Source Permissions (${selectedSourceIds.length} Selected)`}
            </ModalTitle>
            <ModalDescription>
              Control Lock/Unlock state and choose exactly which telecallers can access these leads across CRM queues, searches, and lead pages.
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4 py-1">
            {accessError ? <ErrorMessage message={accessError} /> : null}

            {accessModalMode === "single" && editingRow ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Total Leads</p>
                    <p className="text-xl font-bold text-foreground">{editingRow.totalLeads}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Unassigned</p>
                    <p className="text-xl font-bold text-primary">
                      {editingRow.unassignedLeads}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Assigned</p>
                    <p className="text-xl font-bold text-foreground">
                      {editingRow.assignedLeads}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Status &amp; Created</p>
                    <p className="text-xs font-semibold text-foreground">
                      {editingRow.source.isActive ? "Active" : "Inactive"}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {editingRow.source.createdAt
                        ? formatDate(editingRow.source.createdAt)
                        : "—"}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            <div className="rounded-xl border border-border bg-secondary/30 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    Source Lock Control
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {draftIsLocked
                      ? "Locked: Only selected telecallers below can view or access this Source."
                      : "Unlocked: All active telecallers can view and grab from this Source."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={!draftIsLocked ? "default" : "outline"}
                    onClick={() => setDraftIsLocked(false)}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    Unlock Source
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={draftIsLocked ? "default" : "outline"}
                    onClick={() => setDraftIsLocked(true)}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Lock Source
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-border p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    Telecaller Access Permissions ({draftAllowedUserIds.length} Allowed)
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {draftIsLocked
                      ? "Check telecallers who have permission to access this locked Source."
                      : "Select any telecaller below to automatically switch this Source to Locked custom access."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => {
                      setDraftIsLocked(true);
                      setDraftAllowedUserIds(telecallerDirectory.map((t) => t.userId));
                    }}
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => setDraftAllowedUserIds([])}
                  >
                    Clear All
                  </Button>
                </div>
              </div>

              <SearchInput
                value={staffSearchQuery}
                onValueChange={setStaffSearchQuery}
                placeholder="Search telecaller name..."
              />

              {filteredTelecallersForModal.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No active telecallers found.
                </p>
              ) : (
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  {filteredTelecallersForModal.map((t) => {
                    const isAllowed = !draftIsLocked || draftAllowedUserIds.includes(t.userId);
                    const isChecked = draftAllowedUserIds.includes(t.userId);
                    return (
                      <label
                        key={t.userId}
                        className={
                          isChecked
                            ? "flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-primary/40 bg-blue-50/40 px-3 py-2"
                            : "flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-white px-3 py-2 hover:bg-secondary/30"
                        }
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleDraftTelecaller(t.userId)}
                          />
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {t.fullName}
                            </p>
                            {t.email ? (
                              <p className="text-[11px] text-muted-foreground">{t.email}</p>
                            ) : null}
                          </div>
                        </div>

                        {isAllowed ? (
                          <Badge className="inline-flex items-center gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Access Allowed
                          </Badge>
                        ) : (
                          <Badge className="border-slate-200 bg-slate-100 text-slate-600 text-[11px]">
                            Access Denied
                          </Badge>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <ConfirmationAlert
              tone="info"
              title="Non-Destructive Access Control"
              description="Updating Source Lock or Telecaller permissions takes effect immediately at the PostgreSQL database layer and preserves all existing lead assignments and call history."
            />
          </div>

          <ModalFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSavingAccess}
              onClick={() => {
                setAccessModalMode(null);
                setEditingRow(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSavingAccess}
              onClick={() => {
                void handleSaveAccessModal();
              }}
            >
              {isSavingAccess ? "Updating Permissions..." : "Update Access Permissions"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <RecordFormModal
        open={sourceFormOpen}
        onOpenChange={setSourceFormOpen}
        mode={editingSourceMeta ? "edit" : "add"}
        title={editingSourceMeta ? "Rename Data Source" : "Add Data Source"}
        description="Sources added here appear across bulk uploads, manual lead entry, and CEO access controls."
        submitLabel={editingSourceMeta ? "Save Source" : "Add Source"}
        errorMessage={sourceFormError}
        onSubmit={() => {
          void handleSaveSourceMeta();
        }}
      >
        <TextInputField
          id="crm-data-source-name-input"
          label="Data Source Name"
          required
          value={sourceNameInput}
          onChange={setSourceNameInput}
          placeholder="e.g., Instagram Ad Batch 2, Competition 2027"
        />
      </RecordFormModal>
    </div>
  );
};
