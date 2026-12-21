import * as React from "react";
import {
  BarChart3,
  Megaphone,
  Plus,
  RefreshCw,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import { updateMarketingCampaignStatus } from "@/services";
import type {
  CrmAdmissionRecord,
  CrmLeadRecord,
  CrmLeadSource,
  CrmMarketingCampaignRecord,
  CrmMarketingCampaignReportRecord,
  MarketingCampaignStatus,
  StaffAccountRecord,
} from "@/types";
import {
  buildMarketingCampaignGraphPoints,
  cn,
  computeMarketingCampaignTracking,
  formatCurrencyINR,
  formatDate,
  normalizeErrorMessage,
} from "@/utils";
import {
  AddMarketingCampaignModal,
  UpdateCampaignReportModal,
} from "./MarketingCampaignModals";

export interface MarketingCampaignReportCardProps {
  readonly companyId: string | null;
  readonly campaigns: readonly CrmMarketingCampaignRecord[];
  readonly campaignReports: readonly CrmMarketingCampaignReportRecord[];
  readonly leads: readonly CrmLeadRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
  readonly sources: readonly CrmLeadSource[];
  readonly staffDirectory: readonly StaffAccountRecord[];
  readonly currentUserId?: string | null;
  readonly currentUserName?: string;
  readonly onRefresh: () => void;
}

type CampaignFilterTab = "all" | "Active" | "Inactive";
type CampaignGraphMetric = "dataCollected" | "leadCost" | "amountSpent" | "roas";

const METRIC_META: Array<{
  key: CampaignGraphMetric;
  label: string;
  color: string;
  formatVal: (v: number) => string;
}> = [
  {
    key: "dataCollected",
    label: "Data Collected",
    color: "#2563EB",
    formatVal: (v) => String(Math.round(v)),
  },
  {
    key: "leadCost",
    label: "Lead Cost (₹)",
    color: "#D97706",
    formatVal: (v) => (v > 0 ? formatCurrencyINR(v) : "₹0"),
  },
  {
    key: "amountSpent",
    label: "Amount Spent (₹)",
    color: "#0EA5E9",
    formatVal: (v) => formatCurrencyINR(v),
  },
  {
    key: "roas",
    label: "ROAS",
    color: "#16A34A",
    formatVal: (v) => `${v.toFixed(2)}x`,
  },
];

export const MarketingCampaignReportCard: React.FC<MarketingCampaignReportCardProps> = ({
  companyId,
  campaigns,
  campaignReports,
  leads,
  admissions,
  sources,
  staffDirectory,
  currentUserId,
  currentUserName,
  onRefresh,
}) => {
  const [statusFilter, setStatusFilter] = React.useState<CampaignFilterTab>("all");
  const [graphCampaignId, setGraphCampaignId] = React.useState<string>("all");
  const [graphMetric, setGraphMetric] = React.useState<CampaignGraphMetric>("dataCollected");
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [updateTargetId, setUpdateTargetId] = React.useState<string | null>(null);
  const [isUpdateOpen, setIsUpdateOpen] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const trackedRows = React.useMemo(
    () =>
      computeMarketingCampaignTracking({
        campaigns,
        reports: campaignReports,
        leads,
        admissions,
      }),
    [admissions, campaignReports, campaigns, leads],
  );

  const filteredRows = React.useMemo(() => {
    if (statusFilter === "all") return trackedRows;
    return trackedRows.filter((r) => r.campaign.status === statusFilter);
  }, [statusFilter, trackedRows]);

  const activeCount = React.useMemo(
    () => trackedRows.filter((r) => r.campaign.status === "Active").length,
    [trackedRows],
  );
  const inactiveCount = trackedRows.length - activeCount;

  const totals = React.useMemo(() => {
    let dataCollected = 0;
    let totalSpent = 0;
    let totalRevenue = 0;
    for (const r of trackedRows) {
      dataCollected += r.totalDataCollected;
      totalSpent += r.totalSpent;
      totalRevenue += r.totalRevenue;
    }
    const avgLeadCost =
      totalSpent > 0 && dataCollected > 0
        ? Math.round((totalSpent / dataCollected) * 100) / 100
        : null;
    const overallRoas =
      totalSpent > 0 ? Math.round((totalRevenue / totalSpent) * 100) / 100 : null;
    return { dataCollected, totalSpent, totalRevenue, avgLeadCost, overallRoas };
  }, [trackedRows]);

  const graphPoints = React.useMemo(
    () =>
      buildMarketingCampaignGraphPoints({
        rows: filteredRows,
        selectedCampaignId: graphCampaignId,
        leads,
        admissions,
      }),
    [admissions, filteredRows, graphCampaignId, leads],
  );

  const activeMetricMeta =
    METRIC_META.find((m) => m.key === graphMetric) ?? METRIC_META[0];

  const maxGraphValue = React.useMemo(() => {
    let peak = 1;
    for (const pt of graphPoints) {
      const val = pt[graphMetric];
      if (val > peak) peak = val;
    }
    return peak;
  }, [graphMetric, graphPoints]);

  const handleToggleStatus = async (
    campaign: CrmMarketingCampaignRecord,
    nextStatus: MarketingCampaignStatus,
  ) => {
    if (!companyId || togglingId) return;
    setTogglingId(campaign.id);
    setActionError(null);
    try {
      await updateMarketingCampaignStatus(companyId, campaign.id, nextStatus);
      onRefresh();
    } catch (err) {
      setActionError(normalizeErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <>
      <Card className="border-border bg-white shadow-2xs">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
                Marketing Campaign Report &amp; Tracking
              </CardTitle>
              <CardDescription className="text-xs">
                Track Active &amp; Inactive campaigns, started dates, Data Collected, Lead Cost, ROAS, and performance graphs.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {campaigns.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setUpdateTargetId(
                      graphCampaignId !== "all" ? graphCampaignId : campaigns[0]?.id ?? null,
                    );
                    setIsUpdateOpen(true);
                  }}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Update The Campaign Report
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => setIsAddOpen(true)}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Marketing Campaign
              </Button>
            </div>
          </div>

          {/* Active / Inactive Filter Tabs & Overall Totals */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Campaign status filter" className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "all", label: `All (${trackedRows.length})` },
                  { key: "Active", label: `Active Campaign (${activeCount})` },
                  { key: "Inactive", label: `Inactive Campaign (${inactiveCount})` },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={statusFilter === tab.key ? "default" : "outline"}
                  onClick={() => setStatusFilter(tab.key)}
                  className="h-7 px-2.5 text-xs"
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>
                Data Collected: <strong className="text-foreground tabular-nums">{totals.dataCollected}</strong>
              </span>
              <span>·</span>
              <span>
                Spent: <strong className="text-foreground tabular-nums">{formatCurrencyINR(totals.totalSpent)}</strong>
              </span>
              <span>·</span>
              <span>
                Avg Lead Cost:{" "}
                <strong className="text-foreground tabular-nums">
                  {totals.avgLeadCost !== null ? formatCurrencyINR(totals.avgLeadCost) : "Not Recorded"}
                </strong>
              </span>
              <span>·</span>
              <span>
                ROAS:{" "}
                <strong className="text-emerald-700 tabular-nums">
                  {totals.overallRoas !== null ? `${totals.overallRoas.toFixed(2)}x` : "N/A"}
                </strong>
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {actionError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              {actionError}
            </p>
          ) : null}

          {filteredRows.length === 0 ? (
            <EmptyState
              title="No Marketing Campaigns Added Yet"
              description='Click "+ Add Marketing Campaign" above to launch tracking for Campaign Name, Budget, Spending Limit, Goal, ROI, Data Collected, Lead Cost & ROAS.'
              className="py-6"
            />
          ) : (
            <>
              {/* Campaign Tracking Table */}
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/50 text-muted-foreground">
                      <th className="py-2 pl-3 pr-2 font-semibold">Campaign Name</th>
                      <th className="py-2 px-2 font-semibold">Started Date</th>
                      <th className="py-2 px-2 text-right font-semibold">Data Collected</th>
                      <th className="py-2 px-2 text-right font-semibold">Lead Cost</th>
                      <th className="py-2 px-2 text-right font-semibold">ROAS</th>
                      <th className="py-2 px-2 text-right font-semibold">Budget / Spend</th>
                      <th className="py-2 pl-2 pr-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70 bg-white">
                    {filteredRows.map((row) => {
                      const c = row.campaign;
                      const isActive = c.status === "Active";
                      const isBusy = togglingId === c.id;
                      return (
                        <tr key={c.id} className="hover:bg-secondary/25">
                          <td className="py-2.5 pl-3 pr-2 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-foreground">{c.campaignName}</span>
                              <Badge variant={isActive ? "success" : "secondary"}>
                                {c.status}
                              </Badge>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                              {c.objective ? <span>Obj: {c.objective}</span> : null}
                              {c.aim ? (
                                <span className="inline-flex items-center gap-0.5">
                                  <Target className="h-3 w-3 text-primary" aria-hidden="true" />
                                  {c.aim}
                                </span>
                              ) : null}
                              {c.responsibleName ? (
                                <span>Resp: {c.responsibleName}</span>
                              ) : null}
                            </div>
                          </td>

                          <td className="py-2.5 px-2 align-top whitespace-nowrap text-muted-foreground">
                            <p className="font-medium text-foreground">
                              {formatDate(c.startingDate)}
                            </p>
                            {c.endingDate ? (
                              <p className="text-[10px]">Ends: {formatDate(c.endingDate)}</p>
                            ) : (
                              <p className="text-[10px]">Ongoing</p>
                            )}
                          </td>

                          <td className="py-2.5 px-2 text-right align-top tabular-nums">
                            <p className="font-bold text-primary">{row.totalDataCollected}</p>
                            {c.numericalGoal ? (
                              <p className="text-[10px] text-muted-foreground">
                                Goal: {c.numericalGoal} ({row.goalProgressPct ?? 0}%)
                              </p>
                            ) : null}
                          </td>

                          <td className="py-2.5 px-2 text-right align-top font-semibold tabular-nums">
                            {row.leadCost !== null ? (
                              <span className="text-amber-700">{formatCurrencyINR(row.leadCost)}</span>
                            ) : (
                              <span className="text-[11px] font-normal text-muted-foreground">
                                Not Recorded
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-2 text-right align-top tabular-nums">
                            <p className="font-bold text-emerald-700">
                              {row.roas !== null ? `${row.roas.toFixed(2)}x` : "N/A"}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              Target ROI: {c.targetRoi}%
                            </p>
                          </td>

                          <td className="py-2.5 px-2 text-right align-top tabular-nums">
                            <p className="font-medium text-foreground">
                              {formatCurrencyINR(row.totalSpent)} / {formatCurrencyINR(c.budget)}
                            </p>
                            {c.spendingLimit !== null ? (
                              <p className="text-[10px] text-muted-foreground">
                                Limit: {formatCurrencyINR(c.spendingLimit)}
                              </p>
                            ) : null}
                          </td>

                          <td className="py-2.5 pl-2 pr-3 text-right align-top whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setUpdateTargetId(c.id);
                                  setIsUpdateOpen(true);
                                }}
                                className="h-7 px-2 text-[11px]"
                              >
                                Update Report
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleToggleStatus(c, isActive ? "Inactive" : "Active")
                                }
                                className="h-7 px-2 text-[11px] text-muted-foreground"
                              >
                                {isActive ? "Deactivate" : "Activate"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Campaign Performance Graph */}
              <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-3.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Campaign Performance Graph
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Inspect Data Collected, Lead Cost, Amount Spent &amp; ROAS across campaigns or a single campaign timeline.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select campaign for graph"
                      value={graphCampaignId}
                      onChange={(e) => setGraphCampaignId(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                    >
                      <option value="all">All Filtered Campaigns Comparison</option>
                      {filteredRows.map((r) => (
                        <option key={r.campaign.id} value={r.campaign.id}>
                          {r.campaign.campaignName} ({r.campaign.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {METRIC_META.map((m) => {
                    const active = graphMetric === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setGraphMetric(m.key)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                          active
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-white text-foreground hover:bg-secondary",
                        )}
                      >
                        <TrendingUp className="h-3 w-3" aria-hidden="true" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {graphPoints.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No campaign report updates or matched leads to graph yet. Click &quot;Update Report&quot; to log data.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border bg-white p-3">
                    <div
                      className="flex min-w-[440px] items-end gap-4 pt-6 pb-2"
                      style={{ height: 196 }}
                    >
                      {graphPoints.map((pt) => {
                        const rawVal = pt[graphMetric];
                        const heightPct =
                          maxGraphValue > 0 ? Math.max(4, Math.round((rawVal / maxGraphValue) * 100)) : 4;
                        return (
                          <div
                            key={pt.key}
                            className="flex flex-1 flex-col items-center justify-end gap-1.5"
                            style={{ height: "100%" }}
                          >
                            <span className="text-[10px] font-bold text-foreground tabular-nums">
                              {activeMetricMeta.formatVal(rawVal)}
                            </span>
                            <div className="flex w-full max-w-[54px] flex-1 items-end justify-center">
                              <div
                                className="w-full rounded-t-md transition-all"
                                style={{
                                  height: `${rawVal > 0 ? heightPct : 3}%`,
                                  backgroundColor:
                                    rawVal > 0 ? activeMetricMeta.color : "#E2E8F0",
                                  minHeight: 4,
                                }}
                                title={`${pt.label}: ${activeMetricMeta.formatVal(rawVal)} | Data: ${pt.dataCollected} | Spent: ${formatCurrencyINR(pt.amountSpent)}`}
                              />
                            </div>
                            <span
                              className="max-w-[96px] truncate text-center text-[10px] font-medium text-muted-foreground"
                              title={pt.label}
                            >
                              {pt.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AddMarketingCampaignModal
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        companyId={companyId}
        sources={sources}
        staffDirectory={staffDirectory}
        defaultResponsibleUserId={currentUserId}
        defaultResponsibleName={currentUserName}
        onSuccess={onRefresh}
      />

      <UpdateCampaignReportModal
        open={isUpdateOpen}
        onOpenChange={setIsUpdateOpen}
        companyId={companyId}
        campaigns={campaigns}
        initialCampaignId={updateTargetId}
        onSuccess={onRefresh}
      />
    </>
  );
};
