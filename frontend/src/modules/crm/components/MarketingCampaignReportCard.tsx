import * as React from "react";
import {
  BarChart3,
  Megaphone,
  Plus,
  RefreshCw,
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
  computeMarketingCampaignTracking,
  formatCurrencyINR,
  formatDate,
  normalizeErrorMessage,
} from "@/utils";
import { MarketingCampaignChartPanel } from "./MarketingCampaignChartPanel";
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
                              AIM #{idx + 2} ({extra.aimDisplay.cardMetricLabel}
                              {extra.sourceName ? ` · ${extra.sourceName}` : ""}):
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
            <MarketingCampaignChartPanel
              rows={filteredRows}
              selectedCampaignId={graphCampaignId}
              onCampaignChange={setGraphCampaignId}
              showCampaignSelector
              leads={leads}
              admissions={admissions}
            />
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
