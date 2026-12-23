import * as React from "react";
import { Edit2, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationAlert,
  DataTable,
  ErrorState,
  LoadingState,
  RecordFormModal,
  StatusBadge,
  Switch,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useCrmWorkspace } from "@/hooks";
import { CrmHeaderBar } from "@/modules/crm";
import { toggleWaytoneLeadSource, upsertWaytoneLeadSource } from "@/services";
import type { CrmLeadSource } from "@/types";
import { WAYTONE_CRM_STAGE_NAMES } from "@/types";
import { CRM_ROLE_LABELS, WAYTONE_PIPELINE_STAGE_GROUPS, hasCrmPermission, normalizeErrorMessage } from "@/utils";

export const CrmSettingsPage: React.FC = () => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const [sourceModalOpen, setSourceModalOpen] = React.useState(false);
  const [editingSource, setEditingSource] = React.useState<CrmLeadSource | null>(null);
  const [sourceName, setSourceName] = React.useState("");
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const canManageSources = hasCrmPermission(workspace.roleKey, "manage_sources");

  const sourceColumns: DataTableColumn<CrmLeadSource>[] = [
    {
      key: "name",
      header: "Lead Source",
      cell: (row) => <span className="font-medium text-foreground">{row.name}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Inactive"}
        />
      ),
    },
    {
      key: "actions",
      header: "Controls",
      cell: (row) =>
        canManageSources ? (
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditingSource(row);
                setSourceName(row.name);
                setSubmitError(null);
                setSourceModalOpen(true);
              }}
            >
              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
            <Switch
              checked={row.isActive}
              aria-label={`Toggle ${row.name} active state`}
              onCheckedChange={(checked) => {
                if (!workspace.companyId) return;
                void toggleWaytoneLeadSource(workspace.companyId, row.id, checked)
                  .then(() => {
                    toast.success(`${row.name} updated`);
                    refresh();
                  })
                  .catch((err) => toast.error(normalizeErrorMessage(err)));
              }}
            />
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">View only</span>
        ),
    },
  ];

  const handleSaveSource = async () => {
    if (!sourceName.trim()) {
      setSubmitError("Source name is required.");
      return;
    }
    if (!workspace.companyId) {
      setSubmitError("Active Supabase workspace is required to modify lead sources.");
      return;
    }

    try {
      await upsertWaytoneLeadSource(workspace.companyId, sourceName, editingSource?.id);
      toast.success(editingSource ? "Lead source updated" : "Lead source created");
      setSourceModalOpen(false);
      refresh();
    } catch (err) {
      setSubmitError(normalizeErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="CRM Settings"
        description="Configure lead intake sources, review Waytone's 8-stage pipeline, and inspect RBAC permissions."
        breadcrumbLabel="CRM Settings"
        workspace={workspace}
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading CRM configuration..." rows={4} /> : null}

      {!isLoading && !error ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Configurable Lead Sources</CardTitle>
                <CardDescription>
                  Database-stored and custom-typed sources shared across manuals & bulk imports. Duplicate names differing only by case or spacing are blocked cleanly.
                </CardDescription>
              </div>
              {canManageSources ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingSource(null);
                    setSourceName("");
                    setSubmitError(null);
                    setSourceModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Source
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {!canManageSources ? (
                <ConfirmationAlert
                  tone="info"
                  title="Read-Only Access"
                  description="Source management requires Company CEO, Super Admin, or Marketing Head permissions."
                  className="mb-3"
                />
              ) : null}
              <DataTable
                data={workspace.sources}
                columns={sourceColumns}
                getRowKey={(row) => row.id}
                emptyTitle="No Lead Sources Loaded"
                emptyDescription="Lead sources appear once Waytone CRM migrations are seeded."
              />
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Waytone {WAYTONE_CRM_STAGE_NAMES.length}-Stage Pipeline (6 Groups)</CardTitle>
                <CardDescription>
                  {WAYTONE_CRM_STAGE_NAMES.length} canonical stages: Not Started · Processing · Stuck · Vacation Data · Won · Dead End (Lost is unlocked after any Processing stage).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {WAYTONE_PIPELINE_STAGE_GROUPS.map((group) => (
                  <div key={group.key} className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.label} Stage
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.stages.map((stageName) => (
                        <Badge key={stageName} variant="secondary">
                          {stageName}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Role Permissions Foundation</CardTitle>
                <CardDescription>
                  Active Role: {CRM_ROLE_LABELS[workspace.roleKey]}. Enforced in PostgreSQL RLS and RPCs.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-muted-foreground">
                <p><strong>Super Admin & Company CEO:</strong> Full platform/company CRM access including deletions.</p>
                <p><strong>CRM Manager:</strong> Team lead management, assignments, bulk imports, exports, and reports.</p>
                <p><strong>CRM Employee:</strong> Assigned leads and own follow-ups only (no bulk import/export/delete).</p>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      <RecordFormModal
        open={sourceModalOpen}
        onOpenChange={setSourceModalOpen}
        mode={editingSource ? "edit" : "add"}
        title={editingSource ? "Edit Lead Source" : "Add Lead Source"}
        errorMessage={submitError}
        onSubmit={() => {
          void handleSaveSource();
        }}
      >
        <TextInputField
          id="crm-source-name-input"
          label="Source Name"
          required
          value={sourceName}
          onChange={setSourceName}
          placeholder="e.g., Instagram, Walk-in, School Campaign"
        />
      </RecordFormModal>
    </div>
  );
};
