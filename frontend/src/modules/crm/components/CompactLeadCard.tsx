import * as React from "react";
import { Calendar, MessageCircle, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components";
import { WAYTONE_CRM_STAGE_NAMES, type CrmLeadRecord } from "@/types";
import {
  cn,
  formatDate,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  getTodayIstIso,
  isLeadEligibleForLostStage,
  parseGrabAccessMeta,
  resolveCompactCardAppearance,
  resolveLeadCanonicalStage,
  shouldHideNotInterestedOption,
  toIstDateIso,
} from "@/utils";

export interface CompactLeadCardProps {
  lead: CrmLeadRecord;
  isOverdue?: boolean;
  followupDate?: string | null;
  onCall: (lead: CrmLeadRecord) => void;
  onWhatsApp: (lead: CrmLeadRecord) => void;
  onStageChange?: (lead: CrmLeadRecord, targetLabel: string) => void;
  onFollowupDateClick?: (lead: CrmLeadRecord, currentFollowupIso: string) => void;
  isUpdatingStage?: boolean;
}

export const CompactLeadCard: React.FC<CompactLeadCardProps> = ({
  lead,
  isOverdue = false,
  followupDate,
  onCall,
  onWhatsApp,
  onStageChange,
  onFollowupDateClick,
  isUpdatingStage = false,
}) => {
  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;
  const phoneLabel = formatPhoneNumber(lead.primaryPhone);
  const nameDigits = displayName.replace(/\D/g, "");
  const phoneDigits = (lead.primaryPhone || "").replace(/\D/g, "");
  const isNameSameAsPhone = Boolean(nameDigits && phoneDigits && nameDigits === phoneDigits);
  const latestNote = parseGrabAccessMeta(lead.notes).cleanNotes || "No note yet";
  const appearance = resolveCompactCardAppearance(lead);
  const canonicalStage = resolveLeadCanonicalStage(lead);
  const canMoveToLost = isLeadEligibleForLostStage(lead);

  const todayIst = getTodayIstIso();
  const effectiveFollowupIso = toIstDateIso(followupDate ?? lead.nextFollowupDate);
  const isDueOver =
    Boolean(effectiveFollowupIso) && (isOverdue || effectiveFollowupIso < todayIst);
  const isDueToday = Boolean(effectiveFollowupIso) && effectiveFollowupIso === todayIst;

  const hideNotInterested = shouldHideNotInterestedOption(lead);
  const stageChoices = React.useMemo(
    () => [
      ...WAYTONE_CRM_STAGE_NAMES.filter((stageName) => {
        if (stageName === "Lost") {
          return canMoveToLost || canonicalStage === "Lost";
        }
        if (stageName === "Not Interested" && hideNotInterested && canonicalStage !== "Not Interested") {
          return false;
        }
        return true;
      }),
      "Already Admission Done",
    ],
    [canMoveToLost, canonicalStage, hideNotInterested],
  );

  return (
    <div
      data-testid={`compact-lead-card-${lead.id}`}
      data-status-tone={appearance.tone}
      className={cn(
        "rounded-md border px-2 py-1 transition-colors",
        appearance.containerClass,
        (isOverdue || isDueOver) && "ring-1 ring-red-500/15 border-red-500/15",
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <Link
          to={`/crm/leads/${lead.id}`}
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-baseline gap-1 truncate">
            <p
              className={cn(
                "truncate text-[12.5px] font-semibold leading-tight",
                appearance.isDarkBg ? "text-white" : "text-slate-900",
              )}
            >
              {isNameSameAsPhone ? phoneLabel : displayName}
            </p>
            {!isNameSameAsPhone ? (
              <span
                className={cn(
                  "shrink-0 text-[10.5px] font-medium tabular-nums",
                  appearance.isDarkBg ? "text-white/85" : "text-slate-700",
                )}
              >
                · {phoneLabel}
              </span>
            ) : null}
          </div>
          <p
            className={cn(
              "truncate text-[10.5px] leading-tight",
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
              "h-7 min-w-[30px] gap-1 px-2 text-[11px]",
              appearance.isDarkBg && "bg-white text-slate-900 hover:bg-slate-100",
            )}
          >
            <PhoneCall className="h-3 w-3" aria-hidden="true" />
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
              "h-7 min-w-[30px] gap-1 px-1.5",
              appearance.isDarkBg
                ? "border-white/60 bg-white/95 text-emerald-700 hover:bg-white"
                : "border-emerald-600/35 bg-white/90 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800",
            )}
          >
            <MessageCircle className="h-3 w-3" aria-hidden="true" />
            <span className="hidden text-[11px] font-semibold sm:inline">WhatsApp</span>
          </Button>
        </div>
      </div>

      {onStageChange || effectiveFollowupIso ? (
        <div
          className={cn(
            "mt-1 flex items-center justify-between gap-1.5 border-t pt-1",
            appearance.isDarkBg ? "border-white/15" : "border-black/10",
          )}
        >
          <div className="flex min-w-0 items-center gap-1">
            {effectiveFollowupIso ? (
              onFollowupDateClick ? (
                <button
                  type="button"
                  data-testid={`compact-card-followup-${lead.id}`}
                  data-overdue={isDueOver ? "true" : "false"}
                  title="Click to open calendar and reschedule follow-up date"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFollowupDateClick(lead, effectiveFollowupIso);
                  }}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] leading-none tabular-nums transition-opacity hover:opacity-80",
                    isDueOver
                      ? appearance.isDarkBg
                        ? "border-red-300/60 bg-red-950/70 font-semibold text-red-100"
                        : "border-red-300 bg-red-50 font-semibold text-red-600"
                      : isDueToday
                        ? appearance.isDarkBg
                          ? "border-white/40 bg-white/15 font-semibold text-white"
                          : "border-blue-300 bg-blue-50 font-semibold text-primary"
                        : appearance.isDarkBg
                          ? "border-white/25 bg-white/10 font-medium text-white/90"
                          : "border-slate-300/70 bg-white/75 font-medium text-slate-600",
                  )}
                >
                  <Calendar className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>{formatDate(effectiveFollowupIso)}</span>
                </button>
              ) : (
                <span
                  data-testid={`compact-card-followup-${lead.id}`}
                  data-overdue={isDueOver ? "true" : "false"}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] leading-none tabular-nums",
                    isDueOver
                      ? appearance.isDarkBg
                        ? "border-red-300/60 bg-red-950/70 font-semibold text-red-100"
                        : "border-red-300 bg-red-50 font-semibold text-red-600"
                      : isDueToday
                        ? appearance.isDarkBg
                          ? "border-white/40 bg-white/15 font-semibold text-white"
                          : "border-blue-300 bg-blue-50 font-semibold text-primary"
                        : appearance.isDarkBg
                          ? "border-white/25 bg-white/10 font-medium text-white/90"
                          : "border-slate-300/70 bg-white/75 font-medium text-slate-600",
                  )}
                >
                  <Calendar className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>{formatDate(effectiveFollowupIso)}</span>
                </span>
              )
            ) : onFollowupDateClick ? (
              <button
                type="button"
                title="Click to schedule follow-up date"
                onClick={(e) => {
                  e.stopPropagation();
                  onFollowupDateClick(lead, "");
                }}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-dashed px-1.5 py-0.5 text-[10px] leading-none transition-opacity hover:opacity-80",
                  appearance.isDarkBg
                    ? "border-white/30 text-white/75"
                    : "border-slate-300 text-slate-500 hover:border-primary/40 hover:text-primary",
                )}
              >
                <Calendar className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                <span>Set F/U</span>
              </button>
            ) : (
              <span
                className={cn(
                  "shrink-0 text-[10px]",
                  appearance.isDarkBg ? "text-white/65" : "text-slate-500",
                )}
              >
                No F/U date
              </span>
            )}
          </div>

          {onStageChange ? (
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
                "h-6 min-w-0 max-w-[175px] flex-1 rounded border px-1.5 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60",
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
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
