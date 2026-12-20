import * as React from "react";
import { MessageCircle, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components";
import type { CrmLeadRecord } from "@/types";
import { cn, formatPhoneNumber, resolveCompactCardAppearance } from "@/utils";

export interface CompactLeadCardProps {
  lead: CrmLeadRecord;
  isOverdue?: boolean;
  onCall: (lead: CrmLeadRecord) => void;
  onWhatsApp: (lead: CrmLeadRecord) => void;
}

export const CompactLeadCard: React.FC<CompactLeadCardProps> = ({
  lead,
  isOverdue = false,
  onCall,
  onWhatsApp,
}) => {
  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;
  const phoneLabel = formatPhoneNumber(lead.primaryPhone);
  const latestNote = lead.notes?.trim() || "No note yet";
  const appearance = resolveCompactCardAppearance(lead);

  return (
    <div
      data-testid={`compact-lead-card-${lead.id}`}
      data-status-tone={appearance.tone}
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors",
        appearance.containerClass,
        isOverdue && "ring-2 ring-red-500/80",
      )}
    >
      <Link
        to={`/crm/leads/${lead.id}`}
        className="min-w-0 flex-1 space-y-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <p
          className={cn(
            "truncate text-sm font-semibold leading-tight",
            appearance.isDarkBg ? "text-white" : "text-slate-900",
          )}
        >
          {displayName}
        </p>
        <p
          className={cn(
            "truncate text-xs font-medium tabular-nums",
            appearance.isDarkBg ? "text-white/90" : "text-slate-800",
          )}
        >
          {phoneLabel}
        </p>
        <p
          className={cn(
            "truncate text-xs",
            appearance.isDarkBg ? "text-white/80" : "text-slate-600",
          )}
          title={latestNote}
        >
          {latestNote}
        </p>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            onCall(lead);
          }}
          aria-label={`Call ${displayName}`}
          className={cn(
            "h-10 min-w-[44px] gap-1 px-2.5 sm:h-9",
            appearance.isDarkBg && "bg-white text-slate-900 hover:bg-slate-100",
          )}
        >
          <PhoneCall className="h-4 w-4" aria-hidden="true" />
          <span className="text-xs font-semibold">Call</span>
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
            "h-10 min-w-[44px] gap-1 px-2.5 sm:h-9",
            appearance.isDarkBg
              ? "border-white/60 bg-white/95 text-emerald-700 hover:bg-white"
              : "border-emerald-600/35 bg-white/90 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800",
          )}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span className="hidden text-xs font-semibold sm:inline">WhatsApp</span>
        </Button>
      </div>
    </div>
  );
};
