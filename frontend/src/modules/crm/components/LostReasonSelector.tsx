import * as React from "react";
import { Plus } from "lucide-react";
import { TextInputField } from "@/components";
import {
  buildCommonReasonOptions,
  cn,
  OTHER_LOSS_REASON_VALUE,
} from "@/utils";

export interface LostReasonSelectorProps {
  readonly label?: string;
  readonly required?: boolean;
  readonly lossReasons: ReadonlyArray<{ id: string; name: string }>;
  readonly selectedValue: string;
  readonly customReasonText: string;
  readonly onSelectedValueChange: (val: string) => void;
  readonly onCustomReasonChange: (text: string) => void;
}

export const LostReasonSelector: React.FC<LostReasonSelectorProps> = ({
  label = "Reason (Select Common Option or Other)",
  required = true,
  lossReasons,
  selectedValue,
  customReasonText,
  onSelectedValueChange,
  onCustomReasonChange,
}) => {
  const commonOptions = React.useMemo(
    () => buildCommonReasonOptions(lossReasons),
    [lossReasons],
  );
  const isOtherSelected = selectedValue === OTHER_LOSS_REASON_VALUE;

  return (
    <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          {label}
          {required ? <span className="ml-0.5 text-destructive">*</span> : null}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {commonOptions.map((opt) => {
          const active = selectedValue.trim().toLowerCase() === opt.name.toLowerCase();
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onSelectedValueChange(opt.name)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-foreground hover:bg-secondary/70",
              )}
            >
              {opt.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSelectedValueChange(OTHER_LOSS_REASON_VALUE)}
          className={cn(
            "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors",
            isOtherSelected
              ? "border-primary bg-primary text-white"
              : "border-dashed border-primary/60 bg-blue-50/70 text-primary hover:bg-blue-100/70",
          )}
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Other
        </button>
      </div>

      {isOtherSelected ? (
        <div className="space-y-1 pt-1">
          <TextInputField
            id="lost-reason-custom-input"
            label="Enter Custom Reason"
            required
            value={customReasonText}
            onChange={onCustomReasonChange}
            placeholder="Type custom reason (added to Common Reasons automatically)..."
          />
          <p className="text-[11px] text-muted-foreground">
            Saved custom reasons are automatically added to Common Reasons for future calls.
          </p>
        </div>
      ) : null}
    </div>
  );
};
