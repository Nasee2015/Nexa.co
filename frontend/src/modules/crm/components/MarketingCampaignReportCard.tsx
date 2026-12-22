import * as React from "react";
import {
  BarChart3,
  Megaphone,
  Plus,
  RefreshCw,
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
  CampaignDetailedReportModal,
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
  const [showGraph, setShowGraph] = React.useState(false);
  const [graphCampaignId, setGraphCampaignId] = React.useState<string>("all");
  const [graphMetric, setGraphMetric] = React.useState<CampaignGraphMetric>("dataCollected");
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [editingCampaign, setEditingCampaign] =
    React.useState<CrmMarketingCampaignRecord | null>(null);
  const [detailCampaignId, setDetailCampaignId] = React.useState<string | null>(null);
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
        <CardHeader className="space-y-2.5 pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
                Marketing Campaign Report
              </CardTitle>
              <CardDescription className="text-xs">
                Compact tracking for Leads Collected, Balance, Pending to AIM &amp; Admission Count.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {campaigns.length > 0 ? (
                <Button
                  type="button"
                  variant={showGraph ? "default" : "outline"}
                  size="sm"
                  onClick={() => setShowGraph((prev) => !prev)}
                  className="h-8 gap-1.5 px-2.5 text-xs"
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  {showGraph ? "Hide Graph" : "Graph"}
                </Button>
              ) : null}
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
                  className="h-8 gap-1.5 px-2.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Update Report
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingCampaign(null);
                  setIsAddOpen(true);
                }}
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Campaign
              </Button>
            </div>
          </div>

          <div role="group" aria-label="Campaign status filter" className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: `All (${trackedRows.length})` },
                { key: "Active", label: `Active (${activeCount})` },
                { key: "Inactive", label: `Inactive (${inactiveCount})` },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                type="button"
                size="sm"
                variant={statusFilter === tab.key ? "default" : "outline"}
                onClick={() => setStatusFilter(tab.key)}
                className="h-7 px-2.5 text-[11px]"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {actionError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              {actionError}
            </p>
          ) : null}

          {filteredRows.length === 0 ? (
            <EmptyState
              title="No Marketing Campaigns Added Yet"
              description='Click "+ Add Campaign" above to start tracking Lead Collected, Balance, Pending to AIM & Admissions.'
              className="py-5"
            />
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {filteredRows.map((row) => {
                const c = row.campaign;
                const aimMeta = row.aimDisplay;
                const isActive = c.status === "Active";
                const isBusy = togglingId === c.id;
                const typeLower = (c.campaignType || "Lead / Admission").toLowerCase();
                const isFollowers = typeLower.includes("follower");
                const isBranding = typeLower.includes("brand");

                const primaryMetricLabel = aimMeta.cardMetricLabel;
                const primaryMetricValue = aimMeta.isAdmissionMetric
                  ? row.matchedAdmissions
                  : row.totalDataCollected;
                const balanceDisplay =
                  row.goalBalance !== null
                    ? String(row.goalBalance)
                    : formatCurrencyINR(row.budgetBalance);
                const balanceSubtext =
                  row.goalBalance !== null && c.numericalGoal !== null
                    ? `of ${c.numericalGoal} goal`
                    : "budget left";
                const pendingDisplay =
                  row.pendingToAim !== null
                    ? String(row.pendingToAim)
                    : c.aim.trim() || "—";

                const fourthCard =
                  aimMeta.baseType === "Admissions"
                    ? {
                        label: "Lead Collected",
                        value: String(row.matchedLeadsCount || row.totalDataCollected),
                      }
                    : aimMeta.baseType === "Lead"
                      ? {
                          label: "Admission Completed",
                          value: String(row.matchedAdmissions),
                        }
                      : isFollowers || aimMeta.baseType === "Count"
                        ? {
                            label: `Cost / ${aimMeta.subLabel || "Count"}`,
                            value: row.leadCost !== null ? formatCurrencyINR(row.leadCost) : "₹0",
                          }
                        : {
                            label: "Budget Left",
                            value: formatCurrencyINR(row.budgetBalance),
                          };

                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-border bg-white p-3 shadow-2xs transition-colors hover:border-primary/40"
                  >
                    {/* Card Header: Campaign Name + Status + Type + Compact Actions */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="truncate text-sm font-bold text-foreground">
                            {c.campaignName}
                          </h4>
                          <Badge variant={isActive ? "success" : "secondary"}>
                            {c.status}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] font-medium">
                            {c.campaignType || "Lead / Admission"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Started {formatDate(c.startingDate)}
                          {c.responsibleName ? ` · ${c.responsibleName}` : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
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
                          Update
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingCampaign(c);
                            setIsAddOpen(true);
                          }}
                          className="h-7 px-2 text-[11px]"
                        >
                          Edit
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
                          {isActive ? "Pause" : "Activate"}
                        </Button>
                      </div>
                    </div>

                    {/* 4 Compact Metrics Tailored to AIM Type */}
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-lg border border-border bg-secondary/30 px-2.5 py-2">
                        <p className="truncate text-[10px] font-medium text-muted-foreground">
                          {primaryMetricLabel}
                        </p>
                        <p className="text-base font-bold text-primary tabular-nums">
                          {primaryMetricValue}
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-secondary/30 px-2.5 py-2">
                        <p className="text-[10px] font-medium text-muted-foreground">
                          Balance
                        </p>
                        <p className="text-base font-bold text-foreground tabular-nums">
                          {balanceDisplay}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {balanceSubtext}
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-secondary/30 px-2.5 py-2">
                        <p className="truncate text-[10px] font-medium text-muted-foreground">
                          Pending to AIM ({aimMeta.pendingBadgeLabel})
                        </p>
                        <p className="truncate text-base font-bold text-amber-700 tabular-nums">
                          {pendingDisplay}
                        </p>
                        {row.pendingToAim !== null && c.aim ? (
                          <p className="truncate text-[10px] text-muted-foreground">
                            {c.aim}
                          </p>
                        ) : null}
                      </div>

                      <div className="rounded-lg border border-border bg-secondary/30 px-2.5 py-2">
                        <p className="truncate text-[10px] font-medium text-muted-foreground">
                          {fourthCard.label}
                        </p>
                        <p className="text-base font-bold text-emerald-700 tabular-nums">
                          {fourthCard.value}
                        </p>
                      </div>
                    </div>

                    {row.allAims.length > 1 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {row.allAims.slice(1).map((extra, idx) => (
                          <div
                            key={extra.id}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/30 px-2 py-1 text-[10px]"
                          >
                            <span className="font-semibold text-foreground">
                              AIM #{idx + 2} ({extra.aimDisplay.cardMetricLabel}):
                            </span>
                            <span className="font-bold text-primary tabular-nums">
                              {extra.achieved}
                            </span>
                            {extra.pending !== null ? (
                              <span className="text-amber-700 tabular-nums">
                                ({extra.pending} pending)
                              </span>
                            ) : extra.aim ? (
                              <span className="text-muted-foreground">· {extra.aim}</span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Single Compact Footer Line + View Detailed Report */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>
                          {isFollowers ? "Cost / Follower: " : isBranding ? "Cost / Result: " : "Lead Cost: "}
                          <strong className="text-foreground">
                            {row.leadCost !== null ? formatCurrencyINR(row.leadCost) : "Not Recorded"}
                          </strong>
                        </span>
                        <span>
                          ROAS:{" "}
                          <strong className="text-emerald-700">
                            {row.roas !== null ? `${row.roas.toFixed(2)}x` : "N/A"}
                          </strong>
                        </span>
                        <span>
                          Spend:{" "}
                          <strong className="text-foreground">
                            {formatCurrencyINR(row.totalSpent)} / {formatCurrencyINR(c.budget)}
                          </strong>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDetailCampaignId(c.id)}
                        className="font-semibold text-primary hover:underline"
                      >
                        View Detailed Report →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible Campaign Performance Graph */}
          {showGraph && filteredRows.length > 0 ? (
            <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Campaign Performance Graph
                </p>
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

              <div className="flex flex-wrap items-center gap-1.5">
                {METRIC_META.map((m) => {
                  const active = graphMetric === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setGraphMetric(m.key)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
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
                  No campaign report updates or matched leads to graph yet. Click &quot;Update&quot; to log data.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border bg-white p-3">
                  <div
                    className="flex min-w-[360px] items-end gap-4 pt-6 pb-2"
                    style={{ height: 180 }}
                  >
                    {graphPoints.map((pt) => {
                      const rawVal = pt[graphMetric];
                      const heightPct =
                        maxGraphValue > 0
                          ? Math.max(4, Math.round((rawVal / maxGraphValue) * 100))
                          : 4;
                      return (
                        <div
                          key={pt.key}
                          className="flex flex-1 flex-col items-center justify-end gap-1.5"
                          style={{ height: "100%" }}
                        >
                          <span className="text-[10px] font-bold text-foreground tabular-nums">
                            {activeMetricMeta.formatVal(rawVal)}
                          </span>
                          <div className="flex w-full max-w-[48px] flex-1 items-end justify-center">
                            <div
                              className="w-full rounded-t-md transition-all"
                              style={{
                                height: `${rawVal > 0 ? heightPct : 3}%`,
                                backgroundColor:
                                  rawVal > 0 ? activeMetricMeta.color : "#E2E8F0",
                                minHeight: 4,
                              }}
                              title={`${pt.label}: ${activeMetricMeta.formatVal(rawVal)}`}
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
          ) : null}
        </CardContent>
      </Card>

      <AddMarketingCampaignModal
        open={isAddOpen}
        onOpenChange={(nextOpen) => {
          setIsAddOpen(nextOpen);
          if (!nextOpen) setEditingCampaign(null);
        }}
        companyId={companyId}
        sources={sources}
        staffDirectory={staffDirectory}
        defaultResponsibleUserId={currentUserId}
        defaultResponsibleName={currentUserName}
        editingCampaign={editingCampaign}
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

      <CampaignDetailedReportModal
        open={Boolean(detailCampaignId)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDetailCampaignId(null);
        }}
        row={trackedRows.find((r) => r.campaign.id === detailCampaignId) ?? null}
        leads={leads}
        admissions={admissions}
        onRequestDayUpdate={(cid) => {
          setUpdateTargetId(cid);
          setIsUpdateOpen(true);
        }}
      />
    </>
  );
};
