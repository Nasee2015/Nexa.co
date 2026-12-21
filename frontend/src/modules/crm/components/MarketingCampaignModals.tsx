import * as React from "react";
import {
  Button,
  DatePickerField,
  ErrorMessage,
  Label,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  NumberInputField,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import {
  createMarketingCampaign,
  recordMarketingCampaignReportUpdate,
  updateMarketingCampaign,
} from "@/services";
import type {
  CrmLeadSource,
  CrmMarketingCampaignRecord,
  MarketingCampaignStatus,
  StaffAccountRecord,
} from "@/types";
import {
  cn,
  formatCurrencyINR,
  getTodayIstIso,
  normalizeErrorMessage,
} from "@/utils";

/* -------------------------------------------------------------------------- */
/* 1. Add Marketing Campaign Modal                                            */
/* -------------------------------------------------------------------------- */
export interface AddMarketingCampaignModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly companyId: string | null;
  readonly sources: readonly CrmLeadSource[];
  readonly staffDirectory: readonly StaffAccountRecord[];
  readonly defaultResponsibleUserId?: string | null;
  readonly defaultResponsibleName?: string;
  readonly editingCampaign?: CrmMarketingCampaignRecord | null;
  readonly onSuccess: () => void;
}

const CAMPAIGN_TYPE_OPTIONS = [
  { key: "Lead / Admission", label: "Lead / Admission", defaultObjective: "Lead Generation", defaultAimType: "Admissions" },
  { key: "Followers Increase", label: "Followers Increase Campaign", defaultObjective: "Followers Increase", defaultAimType: "Count" },
  { key: "Branding", label: "Branding Campaign", defaultObjective: "Brand Awareness", defaultAimType: "Count" },
  { key: "__custom__", label: "Other / Custom", defaultObjective: "Branding & Outreach", defaultAimType: "Count" },
] as const;

const AIM_TYPE_OPTIONS = [
  { key: "Admissions", label: "Admissions" },
  { key: "Lead", label: "Lead" },
  { key: "Count", label: "Count" },
  { key: "__custom__", label: "Other" },
] as const;

const OBJECTIVE_SUGGESTIONS = [
  "Lead Generation",
  "Followers Increase",
  "Brand Awareness",
  "Demo Bookings",
  "Admission Drive",
  "Webinar / Workshop Leads",
];

const AddCampaignFormBody: React.FC<{
  companyId: string | null;
  sources: readonly CrmLeadSource[];
  staffDirectory: readonly StaffAccountRecord[];
  defaultResponsibleUserId?: string | null;
  defaultResponsibleName?: string;
  editingCampaign?: CrmMarketingCampaignRecord | null;
  onClose: () => void;
  onSuccess: () => void;
}> = ({
  companyId,
  sources,
  staffDirectory,
  defaultResponsibleUserId,
  defaultResponsibleName = "",
  editingCampaign = null,
  onClose,
  onSuccess,
}) => {
  const [todayIst] = React.useState(() => getTodayIstIso());

  const initialPresetType = editingCampaign
    ? CAMPAIGN_TYPE_OPTIONS.find((o) => o.key !== "__custom__" && o.key === editingCampaign.campaignType)?.key ?? "__custom__"
    : "Lead / Admission";
  const initialCustomType =
    editingCampaign && initialPresetType === "__custom__" ? editingCampaign.campaignType : "";

  const initialPresetAimType = editingCampaign
    ? AIM_TYPE_OPTIONS.find((o) => o.key !== "__custom__" && o.key === editingCampaign.aimType)?.key ?? "__custom__"
    : "Admissions";
  const initialCustomAimType =
    editingCampaign && initialPresetAimType === "__custom__" ? editingCampaign.aimType : "";

  const [campaignTypeOption, setCampaignTypeOption] = React.useState<string>(initialPresetType);
  const [customCampaignType, setCustomCampaignType] = React.useState(initialCustomType);
  const [campaignName, setCampaignName] = React.useState(editingCampaign?.campaignName ?? "");
  const [status, setStatus] = React.useState<MarketingCampaignStatus>(
    editingCampaign?.status ?? "Active",
  );
  const [startingDate, setStartingDate] = React.useState(
    editingCampaign?.startingDate ?? todayIst,
  );
  const [endingDate, setEndingDate] = React.useState(editingCampaign?.endingDate ?? "");
  const [budget, setBudget] = React.useState(
    editingCampaign ? String(editingCampaign.budget) : "",
  );
  const [spendingLimit, setSpendingLimit] = React.useState(
    editingCampaign?.spendingLimit !== null && editingCampaign?.spendingLimit !== undefined
      ? String(editingCampaign.spendingLimit)
      : "",
  );
  const [numericalGoal, setNumericalGoal] = React.useState(
    editingCampaign?.numericalGoal !== null && editingCampaign?.numericalGoal !== undefined
      ? String(editingCampaign.numericalGoal)
      : "",
  );
  const [targetRoi, setTargetRoi] = React.useState(
    editingCampaign ? String(editingCampaign.targetRoi) : "",
  );
  const [objective, setObjective] = React.useState(
    editingCampaign?.objective ?? "Lead Generation",
  );
  const [aimTypeOption, setAimTypeOption] = React.useState<string>(initialPresetAimType);
  const [customAimType, setCustomAimType] = React.useState(initialCustomAimType);
  const [aim, setAim] = React.useState(editingCampaign?.aim ?? "");
  const [responsibleUserId, setResponsibleUserId] = React.useState(
    editingCampaign?.responsibleUserId ?? defaultResponsibleUserId ?? "",
  );
  const [responsibleName, setResponsibleName] = React.useState(
    editingCampaign?.responsibleName ?? defaultResponsibleName,
  );
  const [sourceId, setSourceId] = React.useState(editingCampaign?.sourceId ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resolvedCampaignType =
    campaignTypeOption === "__custom__"
      ? customCampaignType.trim() || "Custom Campaign"
      : campaignTypeOption;

  const resolvedAimType =
    aimTypeOption === "__custom__"
      ? customAimType.trim() || "Custom"
      : aimTypeOption;

  const isFollowersType = resolvedCampaignType.toLowerCase().includes("follower");
  const isBrandingType = resolvedCampaignType.toLowerCase().includes("brand");

  const staffOptions = React.useMemo(() => {
    const active = staffDirectory.filter((s) => s.accountStatus === "active");
    return [
      { value: "", label: "Select staff or type below..." },
      ...active.map((s) => ({ value: s.userId, label: `${s.fullName} (${s.roleName})` })),
    ];
  }, [staffDirectory]);

  const sourceOptions = React.useMemo(
    () => [
      { value: "", label: "Auto-match by Campaign Name / Manual Only" },
      ...sources.map((s) => ({ value: s.id, label: s.name })),
    ],
    [sources],
  );

  const handleStaffChange = (uid: string) => {
    setResponsibleUserId(uid);
    const matched = staffDirectory.find((s) => s.userId === uid);
    if (matched) {
      setResponsibleName(matched.fullName);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || !companyId) return;
    if (!campaignName.trim()) {
      setError("Marketing Campaign Name is required.");
      return;
    }
    if (!startingDate) {
      setError("Starting Date is required.");
      return;
    }
    if (endingDate && endingDate < startingDate) {
      setError("Ending Date cannot be before Starting Date.");
      return;
    }

    const matchedSource = sources.find((s) => s.id === sourceId);

    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        companyId,
        campaignName: campaignName.trim(),
        campaignType: resolvedCampaignType,
        sourceId: sourceId || null,
        sourceName: matchedSource?.name ?? "",
        status,
        startingDate,
        endingDate: endingDate || null,
        budget: Number(budget) || 0,
        spendingLimit: spendingLimit.trim() ? Number(spendingLimit) : null,
        numericalGoal: numericalGoal.trim() ? Math.round(Number(numericalGoal)) : null,
        targetRoi: Number(targetRoi) || 0,
        objective: objective.trim(),
        aim: aim.trim(),
        aimType: resolvedAimType,
        responsibleUserId: responsibleUserId || null,
        responsibleName: responsibleName.trim() || "Marketing Head",
      };
      if (editingCampaign) {
        await updateMarketingCampaign(editingCampaign.id, payload);
      } else {
        await createMarketingCampaign(payload);
      }
      onClose();
      onSuccess();
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Campaign Type</Label>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {CAMPAIGN_TYPE_OPTIONS.map((opt) => {
            const active = campaignTypeOption === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setCampaignTypeOption(opt.key);
                  setObjective(opt.defaultObjective);
                  setAimTypeOption(opt.defaultAimType);
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors",
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {campaignTypeOption === "__custom__" ? (
          <TextInputField
            label="Custom Campaign Type"
            required
            placeholder="e.g. Campus Event / School Drive"
            value={customCampaignType}
            onChange={setCustomCampaignType}
          />
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label>Campaign Status</Label>
        <div className="grid grid-cols-2 gap-2">
          {(["Active", "Inactive"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setStatus(opt)}
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                status === opt
                  ? opt === "Active"
                    ? "border-primary bg-primary text-white"
                    : "border-slate-700 bg-slate-800 text-white"
                  : "border-border bg-white text-foreground hover:bg-secondary",
              )}
            >
              {opt === "Active" ? "Active Campaign" : "Inactive Campaign"}
            </button>
          ))}
        </div>
      </div>

      <TextInputField
        label="Marketing Campaign Name"
        required
        placeholder="e.g. Instagram Spoken English Batch - Dec"
        value={campaignName}
        onChange={setCampaignName}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <DatePickerField
          label="Starting Date"
          required
          value={startingDate}
          onChange={setStartingDate}
        />
        <DatePickerField
          label="Ending Date (Optional)"
          value={endingDate}
          onChange={setEndingDate}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInputField
          label="Budget (₹)"
          min={0}
          step={1}
          placeholder="e.g. 25000"
          value={budget}
          onChange={setBudget}
        />
        <NumberInputField
          label="Spending Limit (₹) (Optional)"
          min={0}
          step={1}
          placeholder="Optional daily/total cap"
          value={spendingLimit}
          onChange={setSpendingLimit}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInputField
          label="Numerical Goal (Optional)"
          min={0}
          step={1}
          placeholder={
            isFollowersType
              ? "Target new followers count (e.g. 1000)"
              : isBrandingType
                ? "Target reach / impressions (e.g. 50000)"
                : "Target leads/data count"
          }
          value={numericalGoal}
          onChange={setNumericalGoal}
        />
        <NumberInputField
          label="Target ROI (%)"
          step={0.1}
          placeholder="e.g. 250"
          value={targetRoi}
          onChange={setTargetRoi}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Objective</Label>
          <input
            type="text"
            list="waytone-campaign-objectives"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Lead Generation / Followers / Branding"
            className="h-9 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground focus:border-primary focus:outline-none"
          />
          <datalist id="waytone-campaign-objectives">
            {OBJECTIVE_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </div>

        <div className="space-y-2">
          <div className="space-y-1.5">
            <Label>AIM Type</Label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {AIM_TYPE_OPTIONS.map((opt) => {
                const active = aimTypeOption === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAimTypeOption(opt.key)}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors",
                      active
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-white text-foreground hover:bg-secondary",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {aimTypeOption === "__custom__" ? (
              <TextInputField
                label="Custom AIM Type"
                required
                placeholder="e.g. Demo Bookings / Reach / Shares"
                value={customAimType}
                onChange={setCustomAimType}
              />
            ) : null}
          </div>

          <TextInputField
            label="AIM Target / Goal"
            placeholder={
              aimTypeOption === "Lead"
                ? "e.g. 200 leads"
                : aimTypeOption === "Count"
                  ? isFollowersType
                    ? "e.g. 1000 followers"
                    : "e.g. 25000 reach"
                  : aimTypeOption === "__custom__"
                    ? `e.g. 50 ${customAimType.trim() || "target"}`
                    : "e.g. 15 admissions"
            }
            value={aim}
            onChange={setAim}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Responsible for Marketing"
          value={responsibleUserId}
          onChange={handleStaffChange}
          options={staffOptions}
        />
        <TextInputField
          label="Responsible Name (Display)"
          placeholder="e.g. Anshida / Agency Team"
          value={responsibleName}
          onChange={setResponsibleName}
        />
      </div>

      <SelectField
        label="Link CRM Lead Source (Optional)"
        value={sourceId}
        onChange={setSourceId}
        options={sourceOptions}
      />

      {error ? <ErrorMessage message={error} /> : null}

      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving Campaign..."
            : editingCampaign
              ? "Save Campaign Changes"
              : "Save Marketing Campaign"}
        </Button>
      </ModalFooter>
    </form>
  );
};

export const AddMarketingCampaignModal: React.FC<AddMarketingCampaignModalProps> = ({
  open,
  onOpenChange,
  companyId,
  sources,
  staffDirectory,
  defaultResponsibleUserId,
  defaultResponsibleName,
  editingCampaign = null,
  onSuccess,
}) => (
  <Modal open={open} onOpenChange={onOpenChange}>
    <ModalContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
      <ModalHeader>
        <ModalTitle>
          {editingCampaign ? "Edit Marketing Campaign" : "Add Marketing Campaign"}
        </ModalTitle>
        <ModalDescription>
          {editingCampaign
            ? "Update campaign name, type, budget, spending limit, goal, ROI, objective, AIM, or status."
            : "Create a tracked Active or Inactive campaign with budget, spending limit, goal, ROI, objective, and aim."}
        </ModalDescription>
      </ModalHeader>
      {open ? (
        <AddCampaignFormBody
          key={editingCampaign?.id ?? "new"}
          companyId={companyId}
          sources={sources}
          staffDirectory={staffDirectory}
          defaultResponsibleUserId={defaultResponsibleUserId}
          defaultResponsibleName={defaultResponsibleName}
          editingCampaign={editingCampaign}
          onClose={() => onOpenChange(false)}
          onSuccess={onSuccess}
        />
      ) : null}
    </ModalContent>
  </Modal>
);

/* -------------------------------------------------------------------------- */
/* 2. Update Campaign Report Modal                                            */
/* -------------------------------------------------------------------------- */
export interface UpdateCampaignReportModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly companyId: string | null;
  readonly campaigns: readonly CrmMarketingCampaignRecord[];
  readonly initialCampaignId?: string | null;
  readonly onSuccess: () => void;
}

const UpdateCampaignReportBody: React.FC<{
  companyId: string | null;
  campaigns: readonly CrmMarketingCampaignRecord[];
  initialCampaignId?: string | null;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ companyId, campaigns, initialCampaignId, onClose, onSuccess }) => {
  const [todayIst] = React.useState(() => getTodayIstIso());
  const defaultId = initialCampaignId || campaigns[0]?.id || "";
  const [campaignId, setCampaignId] = React.useState(defaultId);
  const selectedCampaign = campaigns.find((c) => c.id === campaignId) ?? campaigns[0];

  const [reportDate, setReportDate] = React.useState(todayIst);
  const [dataCollected, setDataCollected] = React.useState("");
  const [amountSpent, setAmountSpent] = React.useState("");
  const [revenueGenerated, setRevenueGenerated] = React.useState("");
  const [roi, setRoi] = React.useState(
    selectedCampaign ? String(selectedCampaign.targetRoi) : "",
  );
  const [status, setStatus] = React.useState<MarketingCampaignStatus>(
    selectedCampaign?.status ?? "Active",
  );
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSelectCampaign = (nextId: string) => {
    setCampaignId(nextId);
    const next = campaigns.find((c) => c.id === nextId);
    if (next) {
      setRoi(String(next.targetRoi));
      setStatus(next.status);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || !companyId || !campaignId) return;
    if (!reportDate) {
      setError("Report Date is required.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await recordMarketingCampaignReportUpdate({
        companyId,
        campaignId,
        reportDate,
        dataCollected: Math.max(0, Math.round(Number(dataCollected) || 0)),
        amountSpent: Math.max(0, Number(amountSpent) || 0),
        revenueGenerated: Math.max(0, Number(revenueGenerated) || 0),
        roi: Number(roi) || 0,
        status,
        notes: notes.trim(),
      });
      onClose();
      onSuccess();
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <SelectField
        label="Campaign"
        value={campaignId}
        onChange={handleSelectCampaign}
        options={campaigns.map((c) => ({
          value: c.id,
          label: `${c.campaignName} (${c.status})`,
        }))}
      />

      {selectedCampaign ? (
        <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          Current Logged Totals: <strong className="text-foreground">{selectedCampaign.dataCollectedManual}</strong> data ·{" "}
          <strong className="text-foreground">{formatCurrencyINR(selectedCampaign.amountSpent)}</strong> spent ·{" "}
          Budget <strong className="text-foreground">{formatCurrencyINR(selectedCampaign.budget)}</strong>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <DatePickerField
          label="Report Date"
          required
          value={reportDate}
          onChange={setReportDate}
        />
        <div className="space-y-1.5">
          <Label>Campaign Status</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(["Active", "Inactive"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setStatus(opt)}
                className={cn(
                  "h-9 rounded-lg border px-2 text-xs font-semibold transition-colors",
                  status === opt
                    ? opt === "Active"
                      ? "border-primary bg-primary text-white"
                      : "border-slate-700 bg-slate-800 text-white"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInputField
          label={
            selectedCampaign?.campaignType.toLowerCase().includes("follower")
              ? "Followers Gained (In This Update)"
              : selectedCampaign?.campaignType.toLowerCase().includes("brand")
                ? "Reach / Result (In This Update)"
                : "Leads / Data Collected (In This Update)"
          }
          min={0}
          step={1}
          required
          placeholder="e.g. 24"
          value={dataCollected}
          onChange={setDataCollected}
        />
        <NumberInputField
          label="Amount Spent (₹)"
          min={0}
          step={0.01}
          required
          placeholder="e.g. 3200"
          value={amountSpent}
          onChange={setAmountSpent}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <NumberInputField
          label="Revenue Generated (₹) (Optional)"
          min={0}
          step={0.01}
          placeholder="Admission revenue from campaign"
          value={revenueGenerated}
          onChange={setRevenueGenerated}
        />
        <NumberInputField
          label="ROI (%)"
          step={0.1}
          placeholder="e.g. 220"
          value={roi}
          onChange={setRoi}
        />
      </div>

      <TextareaField
        label="Report Notes (Optional)"
        placeholder="Creative updates, audience changes, or performance observations..."
        value={notes}
        onChange={setNotes}
      />

      {error ? <ErrorMessage message={error} /> : null}

      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || !campaignId}>
          {isSubmitting ? "Updating Report..." : "Save Campaign Report Update"}
        </Button>
      </ModalFooter>
    </form>
  );
};

export const UpdateCampaignReportModal: React.FC<UpdateCampaignReportModalProps> = ({
  open,
  onOpenChange,
  companyId,
  campaigns,
  initialCampaignId,
  onSuccess,
}) => (
  <Modal open={open} onOpenChange={onOpenChange}>
    <ModalContent className="max-h-[90vh] max-w-xl overflow-y-auto">
      <ModalHeader>
        <ModalTitle>Update Campaign Report</ModalTitle>
        <ModalDescription>
          Record dated Data Collected, Spend, Revenue, and ROI to update campaign tracking &amp; graphs.
        </ModalDescription>
      </ModalHeader>
      {open ? (
        <UpdateCampaignReportBody
          companyId={companyId}
          campaigns={campaigns}
          initialCampaignId={initialCampaignId}
          onClose={() => onOpenChange(false)}
          onSuccess={onSuccess}
        />
      ) : null}
    </ModalContent>
  </Modal>
);
