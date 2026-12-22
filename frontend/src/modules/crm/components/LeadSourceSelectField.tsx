import * as React from "react";
import { Plus } from "lucide-react";
import { Button, Input, Label, TextInputField } from "@/components";
import {
  normalizeLeadSourceName,
  resolveOrCreateWaytoneLeadSource,
} from "@/services";
import { WAYTONE_SUGGESTED_SOURCE_NAMES, type CrmLeadSource } from "@/types";
import { normalizeErrorMessage } from "@/utils";

export const CUSTOM_SOURCE_VALUE = "__custom__";

export interface LeadSourceSelectFieldProps {
  id?: string;
  label?: string;
  required?: boolean;
  companyId?: string | null;
  value: string;
  customSourceName: string;
  sources: readonly CrmLeadSource[];
  onSourceChange: (value: string) => void;
  onCustomSourceNameChange: (name: string) => void;
  onSourceCreated?: (source: CrmLeadSource) => void;
  allowEmptyOption?: boolean;
  emptyOptionLabel?: string;
  error?: string | null;
  placeholder?: string;
}

export const LeadSourceSelectField: React.FC<LeadSourceSelectFieldProps> = ({
  id = "crm-lead-source",
  label = "Lead Source",
  required = false,
  companyId = null,
  value,
  customSourceName,
  sources,
  onSourceChange,
  onCustomSourceNameChange,
  onSourceCreated,
  allowEmptyOption = false,
  emptyOptionLabel = "None",
  error,
  placeholder = "Select lead source...",
}) => {
  const [localAddedSources, setLocalAddedSources] = React.useState<CrmLeadSource[]>([]);
  const [isAddingInline, setIsAddingInline] = React.useState(false);
  const [newSourceDraft, setNewSourceDraft] = React.useState("");
  const [isSavingSource, setIsSavingSource] = React.useState(false);
  const [inlineError, setInlineError] = React.useState<string | null>(null);
  const [inlineSuccess, setInlineSuccess] = React.useState<string | null>(null);

  const mergedSources = React.useMemo(() => {
    const byNorm = new Map<string, CrmLeadSource>();
    for (const s of [...sources, ...localAddedSources]) {
      if (!s.isActive) continue;
      const norm = normalizeLeadSourceName(s.name).toLowerCase();
      if (norm && !byNorm.has(norm)) {
        byNorm.set(norm, s);
      }
    }
    return Array.from(byNorm.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [localAddedSources, sources]);

  const options = React.useMemo(() => {
    const dbByNorm = new Map(
      mergedSources.map((s) => [normalizeLeadSourceName(s.name).toLowerCase(), s]),
    );
    const items: Array<{ value: string; label: string }> = mergedSources.map((s) => ({
      value: s.id,
      label: s.name,
    }));

    for (const suggested of WAYTONE_SUGGESTED_SOURCE_NAMES) {
      const norm = suggested.toLowerCase();
      if (!dbByNorm.has(norm)) {
        items.push({ value: `name:${suggested}`, label: suggested });
      }
    }

    items.push({ value: CUSTOM_SOURCE_VALUE, label: "Other / Custom Source" });
    return items;
  }, [mergedSources]);

  const saveNewSourceToDb = async (rawName: string) => {
    const normalized = normalizeLeadSourceName(rawName);
    if (!normalized) {
      setInlineError("Please enter a Lead Source name.");
      return;
    }
    if (!companyId) {
      onSourceChange(CUSTOM_SOURCE_VALUE);
      onCustomSourceNameChange(normalized);
      setIsAddingInline(false);
      return;
    }

    setIsSavingSource(true);
    setInlineError(null);
    setInlineSuccess(null);
    try {
      const createdId = await resolveOrCreateWaytoneLeadSource(companyId, normalized);
      const createdRecord: CrmLeadSource = {
        id: createdId,
        companyId,
        name: normalized,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      setLocalAddedSources((prev) =>
        prev.some((s) => s.id === createdId) ? prev : [...prev, createdRecord],
      );
      onSourceChange(createdId);
      onCustomSourceNameChange("");
      setNewSourceDraft("");
      setIsAddingInline(false);
      setInlineSuccess(`Added & selected "${normalized}"`);
      onSourceCreated?.(createdRecord);
    } catch (err) {
      setInlineError(normalizeErrorMessage(err));
    } finally {
      setIsSavingSource(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
        {companyId ? (
          <button
            type="button"
            onClick={() => {
              setIsAddingInline((prev) => !prev);
              setInlineError(null);
              setInlineSuccess(null);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:bg-blue-100"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add New Lead Source
          </button>
        ) : null}
      </div>

      {isAddingInline ? (
        <div className="space-y-2 rounded-lg border border-primary/30 bg-blue-50/40 p-2.5">
          <p className="text-[11px] font-medium text-foreground">
            Create &amp; add a new Lead Source to the dropdown (for competitions, events, or campaigns):
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id={`${id}-new-inline`}
              value={newSourceDraft}
              onChange={(e) => setNewSourceDraft(e.target.value)}
              placeholder="e.g. Spelling Bee Competition, School Seminar"
              className="h-8 min-w-[200px] flex-1 bg-white text-xs"
              disabled={isSavingSource}
            />
            <Button
              type="button"
              size="sm"
              disabled={isSavingSource || !newSourceDraft.trim()}
              onClick={() => void saveNewSourceToDb(newSourceDraft)}
              className="h-8 px-3 text-xs"
            >
              {isSavingSource ? "Saving..." : "Save & Select"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isSavingSource}
              onClick={() => {
                setIsAddingInline(false);
                setInlineError(null);
              }}
              className="h-8 px-2 text-xs"
            >
              Cancel
            </Button>
          </div>
          {inlineError ? <p className="text-[11px] text-destructive">{inlineError}</p> : null}
        </div>
      ) : null}

      <select
        id={id}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          onSourceChange(next);
          setInlineSuccess(null);
          if (next !== CUSTOM_SOURCE_VALUE) {
            onCustomSourceNameChange("");
          }
        }}
        className="h-9 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground focus:border-primary focus:outline-none"
      >
        {allowEmptyOption ? <option value="">{emptyOptionLabel}</option> : null}
        {!allowEmptyOption && !value ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {inlineSuccess ? (
        <p className="text-[11px] font-medium text-emerald-700">{inlineSuccess}</p>
      ) : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      {value === CUSTOM_SOURCE_VALUE ? (
        <div className="space-y-1.5">
          <TextInputField
            id={`${id}-custom-input`}
            label="Custom Source Name"
            required
            value={customSourceName}
            onChange={onCustomSourceNameChange}
            placeholder="Type new source (e.g., Spelling Bee Competition, Campus Stall)"
          />
          {companyId && customSourceName.trim() ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSavingSource}
              onClick={() => void saveNewSourceToDb(customSourceName)}
              className="h-7 px-2.5 text-[11px]"
            >
              {isSavingSource ? "Saving..." : "Save to Lead Source Dropdown Now"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
