import * as React from "react";
import { BarChart3, Plus, Trash2, TrendingUp } from "lucide-react";
import {
  Badge,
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
  normalizeLeadSourceName,
  recordMarketingCampaignReportUpdate,
  resolveSourceSelectionToId,
  updateMarketingCampaign,
} from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import type {
  CrmAdmissionRecord,
  CrmLeadRecord,
  CrmLeadSource,
  CrmMarketingCampaignRecord,
  MarketingCampaignAimItem,
  MarketingCampaignAimReportUpdate,
  MarketingCampaignStatus,
  StaffAccountRecord,
} from "@/types";
import {
  buildMarketingCampaignGraphPoints,
  cn,
  formatCurrencyINR,
  formatDate,
  getTodayIstIso,
  normalizeErrorMessage,
  resolveAimTypeDisplay,
  type ComputedMarketingCampaignRow,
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
  { key: "Data", label: "Data" },
  { key: "Count", label: "Count" },
  { key: "__custom__", label: "Other" },
] as const;

interface EditableAimDraft {
  id: string;
  aimTypeOption: string;
  countSubLabel: string;
  customAimType: string;
  aim: string;
}

function toEditableAimDraft(id: string, aimType: string | null | undefined, aim: string): EditableAimDraft {
  const parsed = resolveAimTypeDisplay(aimType);
  const aimTypeOption = parsed.baseType === "Other" ? "__custom__" : parsed.baseType;
  return {
    id,
    aimTypeOption,
    countSubLabel: parsed.baseType === "Count" ? parsed.subLabel : "",
    customAimType: aimTypeOption === "__custom__" ? (aimType ?? "").trim() : "",
    aim,
  };
}

function resolveEditableAimTypeValue(draft: EditableAimDraft): string {
  if (draft.aimTypeOption === "__custom__") {
    return draft.customAimType.trim() || "Custom";
  }
  if (draft.aimTypeOption === "Count") {
    return draft.countSubLabel.trim() ? `Count: ${draft.countSubLabel.trim()}` : "Count";
  }
  return draft.aimTypeOption;
}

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

  const initialAimList: EditableAimDraft[] = editingCampaign
    ? [
        toEditableAimDraft("primary", editingCampaign.aimType, editingCampaign.aim),
        ...(editingCampaign.additionalAims ?? []).map((extra) =>
          toEditableAimDraft(extra.id, extra.aimType, extra.aim),
        ),
      ]
    : [toEditableAimDraft("primary", "Admissions", "")];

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
  const [aimDrafts, setAimDrafts] = React.useState<EditableAimDraft[]>(initialAimList);
  const [responsibleUserId, setResponsibleUserId] = React.useState(
    editingCampaign?.responsibleUserId ?? defaultResponsibleUserId ?? "",
  );
  const [responsibleName, setResponsibleName] = React.useState(
    editingCampaign?.responsibleName ?? defaultResponsibleName,
  );
  const [sourceId, setSourceId] = React.useState(editingCampaign?.sourceId ?? "");
  const [customSourceName, setCustomSourceName] = React.useState("");
  const [localCreatedSources, setLocalCreatedSources] = React.useState<CrmLeadSource[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resolvedCampaignType =
    campaignTypeOption === "__custom__"
      ? customCampaignType.trim() || "Custom Campaign"
      : campaignTypeOption;

  const isFollowersType = resolvedCampaignType.toLowerCase().includes("follower");
  const isBrandingType = resolvedCampaignType.toLowerCase().includes("brand");

  const updateAimDraft = (idx: number, patch: Partial<EditableAimDraft>) => {
    setAimDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const handleAddExtraAim = () => {
    setAimDrafts((prev) => [
      ...prev,
      {
        id: `aim-${Date.now()}-${prev.length + 1}`,
        aimTypeOption: "Count",
        countSubLabel: "",
        customAimType: "",
        aim: "",
      },
    ]);
  };

  const handleRemoveExtraAim = (idx: number) => {
    if (idx === 0) return;
    setAimDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const staffOptions = React.useMemo(() => {
    const active = staffDirectory.filter((s) => s.accountStatus === "active");
    return [
      { value: "", label: "Select staff or type below..." },
      ...active.map((s) => ({ value: s.userId, label: `${s.fullName} (${s.roleName})` })),
    ];
  }, [staffDirectory]);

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
    if (sourceId === CUSTOM_SOURCE_VALUE && !customSourceName.trim()) {
      setError("Please enter the custom Lead Source name.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const resolvedSourceId = sourceId
        ? await resolveSourceSelectionToId(companyId, sourceId, customSourceName)
        : null;
      const allSources = [...sources, ...localCreatedSources];
      const matchedSource = resolvedSourceId
        ? allSources.find((s) => s.id === resolvedSourceId)
        : undefined;
      const resolvedSourceName =
        matchedSource?.name ??
        (sourceId === CUSTOM_SOURCE_VALUE
          ? normalizeLeadSourceName(customSourceName)
          : sourceId.startsWith("name:")
            ? normalizeLeadSourceName(sourceId.slice(5))
            : "");

      const primaryAimDraft = aimDrafts[0] ?? toEditableAimDraft("primary", "Admissions", "");
      const extraAimsPayload: MarketingCampaignAimItem[] = aimDrafts
        .slice(1)
        .filter((d) => d.aim.trim() || d.countSubLabel.trim() || d.customAimType.trim() || d.aimTypeOption)
        .map((d) => ({
          id: d.id,
          aimType: resolveEditableAimTypeValue(d),
          aim: d.aim.trim(),
        }));

      const payload = {
        companyId,
        campaignName: campaignName.trim(),
        campaignType: resolvedCampaignType,
        sourceId: resolvedSourceId || null,
        sourceName: resolvedSourceName,
        status,
        startingDate,
        endingDate: endingDate || null,
        budget: Number(budget) || 0,
        spendingLimit: spendingLimit.trim() ? Number(spendingLimit) : null,
        numericalGoal: numericalGoal.trim() ? Math.round(Number(numericalGoal)) : null,
        targetRoi: Number(targetRoi) || 0,
        objective: objective.trim(),
        aim: primaryAimDraft.aim.trim(),
        aimType: resolveEditableAimTypeValue(primaryAimDraft),
        additionalAims: extraAimsPayload,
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
                  updateAimDraft(0, { aimTypeOption: opt.defaultAimType });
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

      {/* Multi-AIM Section (AIM #1 + "+ ADD AIM" for 2+ AIMs) */}
      <div className="space-y-2.5 rounded-xl border border-border bg-secondary/20 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Campaign AIMs ({aimDrafts.length})</Label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleAddExtraAim}
            className="h-7 gap-1 border-primary/40 bg-white px-2.5 text-[11px] font-semibold text-primary hover:bg-blue-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            ADD AIM
          </Button>
        </div>

        <div className="space-y-2.5">
          {aimDrafts.map((draft, idx) => (
            <div
              key={draft.id}
              className="space-y-2 rounded-lg border border-border bg-white p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-foreground">
                  {idx === 0 ? "Primary AIM (#1)" : `Additional AIM (#${idx + 1})`}
                </span>
                {idx > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveExtraAim(idx)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Remove
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {AIM_TYPE_OPTIONS.map((opt) => {
                  const active = draft.aimTypeOption === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateAimDraft(idx, { aimTypeOption: opt.key })}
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

              {draft.aimTypeOption === "Count" ? (
                <TextInputField
                  label="Count Sub (What to Count)"
                  placeholder="e.g. Followers, Subscribers, Brand Reach, Views"
                  value={draft.countSubLabel}
                  onChange={(val) => updateAimDraft(idx, { countSubLabel: val })}
                />
              ) : null}

              {draft.aimTypeOption === "__custom__" ? (
                <TextInputField
                  label="Custom AIM Type"
                  required
                  placeholder="e.g. Demo Bookings / Registrations / Shares"
                  value={draft.customAimType}
                  onChange={(val) => updateAimDraft(idx, { customAimType: val })}
                />
              ) : null}

              <TextInputField
                label="AIM Target / Goal"
                placeholder={
                  draft.aimTypeOption === "Lead"
                    ? "e.g. 200 leads"
                    : draft.aimTypeOption === "Data"
                      ? "e.g. 300 data entries"
                      : draft.aimTypeOption === "Count"
                        ? `e.g. 1000 ${draft.countSubLabel.trim() || (isFollowersType ? "followers" : "count")}`
                        : draft.aimTypeOption === "__custom__"
                          ? `e.g. 50 ${draft.customAimType.trim() || "target"}`
                          : "e.g. 15 admissions"
                }
                value={draft.aim}
                onChange={(val) => updateAimDraft(idx, { aim: val })}
              />
            </div>
          ))}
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

      <LeadSourceSelectField
        id="campaign-lead-source"
        label="Link CRM Lead Source (Optional)"
        companyId={companyId}
        allowEmptyOption
        emptyOptionLabel="Auto-match by Campaign Name / Manual Only"
        value={sourceId}
        customSourceName={customSourceName}
        sources={sources}
        onSourceChange={setSourceId}
        onCustomSourceNameChange={setCustomSourceName}
        onSourceCreated={(created) =>
          setLocalCreatedSources((prev) =>
            prev.some((s) => s.id === created.id) ? prev : [...prev, created],
          )
        }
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
  const [extraAimCounts, setExtraAimCounts] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSelectCampaign = (nextId: string) => {
    setCampaignId(nextId);
    const next = campaigns.find((c) => c.id === nextId);
    if (next) {
      setRoi(String(next.targetRoi));
      setStatus(next.status);
      setExtraAimCounts({});
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || !companyId || !campaignId) return;
    if (!reportDate) {
      setError("Report Date is required.");
      return;
    }

    const aimUpdates: MarketingCampaignAimReportUpdate[] = (
      selectedCampaign?.additionalAims ?? []
    )
      .map((extra) => ({
        aimId: extra.id,
        aimType: extra.aimType,
        count: Math.max(0, Math.round(Number(extraAimCounts[extra.id] ?? 0) || 0)),
      }))
      .filter((item) => item.count > 0);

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
        aimUpdates,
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
          label={resolveAimTypeDisplay(selectedCampaign?.aimType).updateInputLabel}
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

      {(selectedCampaign?.additionalAims?.length ?? 0) > 0 ? (
        <div className="space-y-2 rounded-lg border border-border bg-secondary/20 p-2.5">
          <p className="text-[11px] font-semibold text-foreground">
            Additional AIM Updates
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {selectedCampaign!.additionalAims.map((extra, idx) => {
              const disp = resolveAimTypeDisplay(extra.aimType);
              return (
                <NumberInputField
                  key={extra.id}
                  label={`AIM #${idx + 2}: ${disp.cardMetricLabel}`}
                  min={0}
                  step={1}
                  placeholder={extra.aim ? `Target: ${extra.aim}` : "0"}
                  value={extraAimCounts[extra.id] ?? ""}
                  onChange={(val) =>
                    setExtraAimCounts((prev) => ({ ...prev, [extra.id]: val }))
                  }
                />
              );
            })}
          </div>
        </div>
      ) : null}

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

/* -------------------------------------------------------------------------- */
/* 3. View Detailed Campaign Report Modal (Day-by-Day Graph + History)        */
/* -------------------------------------------------------------------------- */
export interface CampaignDetailedReportModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly row: ComputedMarketingCampaignRow | null;
  readonly leads: readonly CrmLeadRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
  readonly onRequestDayUpdate: (campaignId: string) => void;
}

type DetailGraphMetric = "dataCollected" | "amountSpent" | "leadCost" | "roas";

export const CampaignDetailedReportModal: React.FC<CampaignDetailedReportModalProps> = ({
  open,
  onOpenChange,
  row,
  leads,
  admissions,
  onRequestDayUpdate,
}) => {
  const [graphMetric, setGraphMetric] = React.useState<DetailGraphMetric>("dataCollected");

  const dailyPoints = React.useMemo(() => {
    if (!row) return [];
    return buildMarketingCampaignGraphPoints({
      rows: [row],
      selectedCampaignId: row.campaign.id,
      leads,
      admissions,
    });
  }, [admissions, leads, row]);

  if (!row) return null;

  const c = row.campaign;
  const aimDisplay = row.aimDisplay;
  const primaryValue = aimDisplay.isAdmissionMetric
    ? row.matchedAdmissions
    : row.totalDataCollected;

  const metricTabs: Array<{
    key: DetailGraphMetric;
    label: string;
    color: string;
    formatVal: (v: number) => string;
  }> = [
    {
      key: "dataCollected",
      label: aimDisplay.cardMetricLabel,
      color: "#2563EB",
      formatVal: (v) => String(Math.round(v)),
    },
    {
      key: "amountSpent",
      label: "Amount Spent (₹)",
      color: "#0EA5E9",
      formatVal: (v) => formatCurrencyINR(v),
    },
    {
      key: "leadCost",
      label: "Cost / Unit (₹)",
      color: "#D97706",
      formatVal: (v) => (v > 0 ? formatCurrencyINR(v) : "₹0"),
    },
    {
      key: "roas",
      label: "ROAS (x)",
      color: "#16A34A",
      formatVal: (v) => `${v.toFixed(2)}x`,
    },
  ];

  const activeMetric = metricTabs.find((m) => m.key === graphMetric) ?? metricTabs[0];
  let maxVal = 1;
  for (const pt of dailyPoints) {
    if (pt[graphMetric] > maxVal) maxVal = pt[graphMetric];
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <ModalHeader>
          <div className="flex flex-wrap items-center gap-2">
            <ModalTitle>{c.campaignName}</ModalTitle>
            <Badge variant={c.status === "Active" ? "success" : "secondary"}>{c.status}</Badge>
            <Badge variant="outline">{c.campaignType || "Lead / Admission"}</Badge>
            <Badge variant="info">{aimDisplay.cardMetricLabel}</Badge>
          </div>
          <ModalDescription>
            Started {formatDate(c.startingDate)}
            {c.endingDate ? ` · Ends ${formatDate(c.endingDate)}` : " · Ongoing"}
            {c.responsibleName ? ` · Responsible: ${c.responsibleName}` : ""}
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-4">
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-secondary/30 p-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                {aimDisplay.cardMetricLabel}
              </p>
              <p className="text-lg font-bold text-primary tabular-nums">{primaryValue}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">Balance</p>
              <p className="text-lg font-bold text-foreground tabular-nums">
                {row.goalBalance !== null ? row.goalBalance : formatCurrencyINR(row.budgetBalance)}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {row.goalBalance !== null && c.numericalGoal !== null
                  ? `of ${c.numericalGoal} goal`
                  : "budget left"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Pending to AIM ({aimDisplay.pendingBadgeLabel})
              </p>
              <p className="text-lg font-bold text-amber-700 tabular-nums">
                {row.pendingToAim !== null ? row.pendingToAim : c.aim || "—"}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/30 p-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">Spend / Budget</p>
              <p className="text-sm font-bold text-foreground tabular-nums">
                {formatCurrencyINR(row.totalSpent)} / {formatCurrencyINR(c.budget)}
              </p>
              <p className="text-[10px] text-muted-foreground">
                ROAS: {row.roas !== null ? `${row.roas.toFixed(2)}x` : "N/A"}
              </p>
            </div>
          </div>

          <div className="grid gap-2 rounded-lg border border-border bg-white p-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">Objective:</span>{" "}
              <strong className="text-foreground">{c.objective || "—"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">AIM Target:</span>{" "}
              <strong className="text-foreground">{c.aim || "—"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Spending Limit:</span>{" "}
              <strong className="text-foreground">
                {c.spendingLimit !== null ? formatCurrencyINR(c.spendingLimit) : "No Limit"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">Cost / Unit &amp; Target ROI:</span>{" "}
              <strong className="text-foreground">
                {row.leadCost !== null ? formatCurrencyINR(row.leadCost) : "Not Recorded"} ·{" "}
                {c.targetRoi}%
              </strong>
            </div>
          </div>

          {row.allAims.length > 1 ? (
            <div className="space-y-1.5 rounded-lg border border-border bg-secondary/20 p-3">
              <p className="text-xs font-semibold text-foreground">
                All Campaign AIMs ({row.allAims.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {row.allAims.map((a, idx) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-white px-2.5 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        AIM #{idx + 1}: {a.aimDisplay.cardMetricLabel}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Target: {a.aim || "Not set"}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-bold text-primary">{a.achieved}</p>
                      {a.pending !== null ? (
                        <p className="text-[10px] font-medium text-amber-700">
                          {a.pending} pending
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Day-by-Day Update Graph */}
          <div className="space-y-2.5 rounded-xl border border-border bg-secondary/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                Day-by-Day Campaign Update Graph
              </p>
              <div className="flex flex-wrap gap-1.5">
                {metricTabs.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setGraphMetric(m.key)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                      graphMetric === m.key
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-white text-foreground hover:bg-secondary",
                    )}
                  >
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {dailyPoints.length === 0 ? (
              <p className="py-5 text-center text-xs text-muted-foreground">
                No day-by-day updates logged yet. Click &quot;+ Log Day Update&quot; to add today&apos;s update.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-white p-3">
                <div
                  className="flex min-w-[340px] items-end gap-3 pt-6 pb-2"
                  style={{ height: 184 }}
                >
                  {dailyPoints.map((pt) => {
                    const val = pt[graphMetric];
                    const heightPct =
                      maxVal > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 4;
                    return (
                      <div
                        key={pt.key}
                        className="flex flex-1 flex-col items-center justify-end gap-1.5"
                        style={{ height: "100%" }}
                      >
                        <span className="text-[10px] font-bold text-foreground tabular-nums">
                          {activeMetric.formatVal(val)}
                        </span>
                        <div className="flex w-full max-w-[44px] flex-1 items-end justify-center">
                          <div
                            className="w-full rounded-t-md transition-all"
                            style={{
                              height: `${val > 0 ? heightPct : 3}%`,
                              backgroundColor: val > 0 ? activeMetric.color : "#E2E8F0",
                              minHeight: 4,
                            }}
                            title={`${pt.label}: ${activeMetric.formatVal(val)}`}
                          />
                        </div>
                        <span className="text-center text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                          {pt.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Day-by-Day Update Log Table */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-foreground">
              Day-by-Day Update Logs ({row.reports.length})
            </p>
            {row.reports.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border bg-secondary/20 py-4 text-center text-xs text-muted-foreground">
                No dated report updates recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/50 text-muted-foreground">
                      <th className="py-2 pl-3 pr-2 font-medium">Date</th>
                      <th className="py-2 px-2 text-right font-medium">{aimDisplay.cardMetricLabel}</th>
                      <th className="py-2 px-2 text-right font-medium">Spent</th>
                      <th className="py-2 px-2 text-right font-medium">Revenue</th>
                      <th className="py-2 px-2 text-right font-medium">ROI</th>
                      <th className="py-2 pl-2 pr-3 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70 bg-white">
                    {[...row.reports]
                      .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
                      .map((rep) => (
                        <tr key={rep.id}>
                          <td className="py-2 pl-3 pr-2 font-medium whitespace-nowrap">
                            {formatDate(rep.reportDate)}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-primary tabular-nums">
                            {rep.dataCollected}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums">
                            {formatCurrencyINR(rep.amountSpent)}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums">
                            {formatCurrencyINR(rep.revenueGenerated)}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums">{rep.roi}%</td>
                          <td className="py-2 pl-2 pr-3 text-muted-foreground">
                            {rep.notes || "—"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onRequestDayUpdate(c.id);
            }}
          >
            + Log Day Update
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
