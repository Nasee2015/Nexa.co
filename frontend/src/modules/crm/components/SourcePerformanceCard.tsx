import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  type DataTableColumn,
} from "@/components";
import {
  computeSourcePerformanceRows,
  fetchSourcePerformanceMetrics,
} from "@/services";
import type {
  CrmLeadRecord,
  CrmLeadSource,
  CrmSourcePerformanceRow,
} from "@/types";
import { formatCurrencyINR } from "@/utils";

export interface SourcePerformanceCardProps {
  companyId: string | null;
  leads: readonly CrmLeadRecord[];
  sources: readonly CrmLeadSource[];
  title?: string;
  description?: string;
}

export const SourcePerformanceCard: React.FC<SourcePerformanceCardProps> = ({
  companyId,
  leads,
  sources,
  title = "Source Performance Report",
  description = "Real lead outcomes per source. Closing Rate = Admission Won / Total Leads × 100. Missing acquisition cost shows as Not Recorded (never ₹0).",
}) => {
  const baselineRows = React.useMemo(
    () => computeSourcePerformanceRows({ leads, sources }),
    [leads, sources],
  );
  const [liveState, setLiveState] = React.useState<{
    companyId: string;
    rows: CrmSourcePerformanceRow[];
  } | null>(null);

  React.useEffect(() => {
    if (!companyId) {
      return;
    }
    let cancelled = false;
    void fetchSourcePerformanceMetrics(companyId, leads, sources)
      .then((rows) => {
        if (!cancelled) {
          setLiveState({ companyId, rows });
        }
      })
      .catch(() => {
        // Keep synchronous lead/source baseline rows if auxiliary cost query fails
      });

    return () => {
      cancelled = true;
    };
  }, [companyId, leads, sources]);

  const rows =
    companyId && liveState?.companyId === companyId ? liveState.rows : baselineRows;

  const columns: DataTableColumn<CrmSourcePerformanceRow>[] = [
    {
      key: "sourceName",
      header: "Lead Source",
      sortValue: (row) => row.sourceName,
      cell: (row) => <span className="font-medium text-foreground">{row.sourceName}</span>,
    },
    {
      key: "totalLeads",
      header: "Total Leads",
      sortValue: (row) => row.totalLeads,
      cell: (row) => row.totalLeads,
    },
    {
      key: "connectedLeads",
      header: "Connected",
      sortValue: (row) => row.connectedLeads,
      cell: (row) => row.connectedLeads,
    },
    {
      key: "demoCompleted",
      header: "Demo Completed",
      sortValue: (row) => row.demoCompleted,
      cell: (row) => row.demoCompleted,
    },
    {
      key: "admissionWon",
      header: "Admission Won",
      sortValue: (row) => row.admissionWon,
      cell: (row) => (
        <span className="font-semibold text-success">{row.admissionWon}</span>
      ),
    },
    {
      key: "lostLeads",
      header: "Lost",
      sortValue: (row) => row.lostLeads,
      cell: (row) => <span className="text-destructive">{row.lostLeads}</span>,
    },
    {
      key: "closingRate",
      header: "Closing Rate",
      sortValue: (row) => row.closingRate,
      cell: (row) => <span className="font-semibold text-primary">{row.closingRate}%</span>,
    },
    {
      key: "totalRecordedCost",
      header: "Recorded Cost",
      sortValue: (row) => row.totalRecordedCost ?? -1,
      cell: (row) =>
        row.totalRecordedCost !== null ? (
          <div>
            <span className="font-medium text-foreground">
              {formatCurrencyINR(row.totalRecordedCost)}
            </span>
            <p className="text-[11px] text-muted-foreground">
              {row.recordedCostCount} recorded
            </p>
          </div>
        ) : (
          <span className="text-xs italic text-muted-foreground">Not Recorded</span>
        ),
    },
    {
      key: "avgCostPerAdmission",
      header: "Avg Cost / Admission (Calculated)",
      sortValue: (row) => row.avgCostPerAdmission ?? -1,
      cell: (row) =>
        row.avgCostPerAdmission !== null ? (
          <span className="font-medium text-foreground">
            {formatCurrencyINR(row.avgCostPerAdmission)}
          </span>
        ) : (
          <span className="text-xs italic text-muted-foreground">Not Recorded</span>
        ),
    },
  ];

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          data={rows}
          columns={columns}
          getRowKey={(row) => row.sourceName}
          pageSize={8}
          emptyTitle="No Source Performance Data"
          emptyDescription="Source conversion metrics and recorded acquisition costs appear once enquiries exist."
        />
      </CardContent>
    </Card>
  );
};
