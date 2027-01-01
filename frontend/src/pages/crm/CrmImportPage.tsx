import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  LoadingState,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import { useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import { CrmHeaderBar, LeadBulkImportWizard } from "@/modules/crm";
import type { CrmImportJobRecord } from "@/types";
import { formatDateTime } from "@/utils";

export const CrmImportPage: React.FC = () => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const isInitialLoading =
    isLoading &&
    !workspace.schemaReady &&
    workspace.leads.length === 0 &&
    workspace.importJobs.length === 0;

  const historyColumns: DataTableColumn<CrmImportJobRecord>[] = [
    {
      key: "fileName",
      header: "File",
      cell: (row) => <span className="font-medium text-foreground">{row.fileName}</span>,
    },
    {
      key: "fileType",
      header: "Format",
      cell: (row) => row.fileType.toUpperCase(),
    },
    {
      key: "counts",
      header: "Summary",
      cell: (row) =>
        `${row.importedCount} imported · ${row.duplicateCount} dup · ${row.skippedCount} skipped · ${row.failedCount} failed`,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "createdAt",
      header: "Imported At",
      cell: (row) => formatDateTime(row.createdAt),
    },
  ];

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="Import Leads"
        description="Bulk upload student enquiries from Excel (.xlsx) or CSV (.csv) with duplicate review and retry protection."
        breadcrumbLabel="Import Leads"
        workspace={workspace}
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isInitialLoading ? <LoadingState label="Loading import workspace..." rows={4} /> : null}

      {!isInitialLoading && !error ? (
        <>
          <LeadBulkImportWizard
            companyId={workspace.companyId}
            isAuthenticated={workspace.isAuthenticated}
            roleKey={workspace.roleKey}
            existingLeads={workspace.leads}
            sources={workspace.sources}
            employees={workspace.employees}
            staffDirectory={roleOps.staffDirectory}
            courses={workspace.courses}
            onImportCompleted={refresh}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Import History & Audit Jobs</CardTitle>
              <CardDescription>
                Tracks completed batch uploads and enforces idempotency keys to block duplicate retries.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                data={workspace.importJobs}
                columns={historyColumns}
                getRowKey={(row) => row.id}
                emptyTitle="No Import Jobs Yet"
                emptyDescription="Completed bulk CSV and Excel uploads appear in this audit log."
              />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
};
