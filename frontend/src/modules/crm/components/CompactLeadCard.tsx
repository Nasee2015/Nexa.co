import * as React from "react";
import { MessageCircle, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components";
import { WAYTONE_CRM_STAGE_NAMES, type CrmLeadRecord } from "@/types";
import {
  cn,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  isLeadEligibleForLostStage,
  resolveCompactCardAppearance,
  resolveLeadCanonicalStage,
} from "@/utils";

export interface CompactLeadCardProps {
  lead: CrmLeadRecord;
  isOverdue?: boolean;
  onCall: (lead: CrmLeadRecord) => void;
  onWhatsApp: (lead: CrmLeadRecord) => void;
  onStageChange?: (lead: CrmLeadRecord, targetLabel: string) => void;
  isUpdatingStage?: boolean;
}

export const CompactLeadCard: React.FC<CompactLeadCardProps> = ({
  lead,
  isOverdue = false,
  onCall,
  onWhatsApp,
  onStageChange,
  isUpdatingStage = false,
}) => {
  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;
  const phoneLabel = formatPhoneNumber(lead.primaryPhone);
  const latestNote = lead.notes?.trim() || "No note yet";
  const appearance = resolveCompactCardAppearance(lead);
  const canonicalStage = resolveLeadCanonicalStage(lead);
  const canMoveToLost = isLeadEligibleForLostStage(lead);

  const stageChoices = React.useMemo(
    () =>
      WAYTONE_CRM_STAGE_NAMES.filter(
        (stageName) => stageName !== "Lost" || canMoveToLost || canonicalStage === "Lost",
      ),
    [canMoveToLost, canonicalStage],
  );

  return (
    <div
      data-testid={`compact-lead-card-${lead.id}`}
      data-status-tone={appearance.tone}
      className={cn(
        "rounded-lg border px-2.5 py-1.5 transition-colors",
        appearance.containerClass,
        isOverdue && "ring-1 ring-red-500/35 border-red-400/45",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/crm/leads/${lead.id}`}
          className="min-w-0 flex-1 space-y-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-baseline gap-1.5 truncate">
            <p
              className={cn(
                "truncate text-[13px] font-semibold leading-tight",
                appearance.isDarkBg ? "text-white" : "text-slate-900",
              )}
            >
              {displayName}
            </p>
            <span
              className={cn(
                "shrink-0 text-[11px] font-medium tabular-nums",
                appearance.isDarkBg ? "text-white/85" : "text-slate-700",
              )}
            >
              · {phoneLabel}
            </span>
          </div>
          <p
            className={cn(
              "truncate text-[11px] leading-tight",
              appearance.isDarkBg ? "text-white/80" : "text-slate-600",
            )}
            title={latestNote}
          >
            {latestNote}
          </p>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onCall(lead);
            }}
            aria-label={`Call ${displayName}`}
            className={cn(
              "h-8 min-w-[36px] gap-1 px-2 text-xs",
              appearance.isDarkBg && "bg-white text-slate-900 hover:bg-slate-100",
            )}
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-semibold">Call</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              onWhatsApp(lead);
            }}
            aria-label={`WhatsApp ${displayName}`}
            className={cn(
              "h-8 min-w-[34px] gap-1 px-2",
              appearance.isDarkBg
                ? "border-white/60 bg-white/95 text-emerald-700 hover:bg-white"
                : "border-emerald-600/35 bg-white/90 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800",
            )}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden text-xs font-semibold sm:inline">WhatsApp</span>
          </Button>
        </div>
      </div>

      {onStageChange ? (
        <div
          className={cn(
            "mt-1.5 flex items-center justify-between gap-2 border-t pt-1",
            appearance.isDarkBg ? "border-white/15" : "border-black/10",
          )}
        >
          <span
            className={cn(
              "shrink-0 text-[10px] font-semibold uppercase tracking-wide",
              appearance.isDarkBg ? "text-white/75" : "text-slate-600",
            )}
          >
            Status
          </span>
          <select
            aria-label={`Update lead status for ${displayName}`}
            disabled={isUpdatingStage}
            value={canonicalStage}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (nextVal && nextVal !== canonicalStage) {
                onStageChange(lead, nextVal);
              }
            }}
            className={cn(
              "h-7 min-w-0 flex-1 rounded border px-2 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60",
              appearance.isDarkBg
                ? "border-white/25 bg-slate-800 text-white"
                : "border-slate-300/80 bg-white/95 text-slate-900",
            )}
          >
            {stageChoices.map((stageName) => (
              <option
                key={stageName}
                value={stageName}
                className="bg-white text-slate-900"
              >
                {formatLeadStatusOptionLabel(stageName)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
};
