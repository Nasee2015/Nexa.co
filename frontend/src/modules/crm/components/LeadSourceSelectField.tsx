import * as React from "react";
import { SelectField, TextInputField } from "@/components";
import type { CrmLeadSource } from "@/types";

export const CUSTOM_SOURCE_VALUE = "__custom__";

const SUGGESTED_SOURCE_NAMES = [
  "Facebook Ads",
  "Instagram Ads",
  "Google Ads",
  "Website",
  "Referral",
  "Walk-in",
  "WhatsApp",
  "Personal Data Collection",
  "Friend Reference",
  "Direct Contact",
];

export interface LeadSourceSelectFieldProps {
  id?: string;
  label?: string;
  required?: boolean;
  value: string;
  customSourceName: string;
  sources: readonly CrmLeadSource[];
  onSourceChange: (value: string) => void;
  onCustomSourceNameChange: (name: string) => void;
  error?: string | null;
  placeholder?: string;
}

export const LeadSourceSelectField: React.FC<LeadSourceSelectFieldProps> = ({
  id = "crm-lead-source",
  label = "Lead Source",
  required = false,
  value,
  customSourceName,
  sources,
  onSourceChange,
  onCustomSourceNameChange,
  error,
  placeholder = "Select lead source...",
}) => {
  const activeDbSources = React.useMemo(
    () => sources.filter((s) => s.isActive),
    [sources],
  );

  const options = React.useMemo(() => {
    const dbByNorm = new Map(
      activeDbSources.map((s) => [s.name.trim().replace(/\s+/g, " ").toLowerCase(), s]),
    );
    const items: Array<{ value: string; label: string }> = activeDbSources.map((s) => ({
      value: s.id,
      label: s.name,
    }));

    // Include suggested standard sources cleanly if not yet fetched/seeded in DB
    for (const suggested of SUGGESTED_SOURCE_NAMES) {
      const norm = suggested.toLowerCase();
      if (!dbByNorm.has(norm)) {
        items.push({ value: `name:${suggested}`, label: suggested });
      }
    }

    items.push({ value: CUSTOM_SOURCE_VALUE, label: "Other / Custom Source" });
    return items;
  }, [activeDbSources]);

  return (
    <div className="space-y-2.5">
      <SelectField
        id={id}
        label={label}
        required={required}
        value={value}
        onChange={(next) => {
          onSourceChange(next);
          if (next !== CUSTOM_SOURCE_VALUE) {
            onCustomSourceNameChange("");
          }
        }}
        options={options}
        placeholder={placeholder}
        error={error}
      />

      {value === CUSTOM_SOURCE_VALUE ? (
        <TextInputField
          id={`${id}-custom-input`}
          label="Custom Source Name"
          required
          value={customSourceName}
          onChange={onCustomSourceNameChange}
          placeholder="Type new source (e.g., Campus Stall, Alumni Referral)"
        />
      ) : null}
    </div>
  );
};
