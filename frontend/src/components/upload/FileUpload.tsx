import * as React from "react";
import { FileText, Upload, X } from "lucide-react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ProgressIndicator } from "@/components/feedback/ProgressIndicator";
import { Button } from "@/components/ui/button";
import { cn, formatFileSize } from "@/utils";

export interface SelectedUploadFile {
  file: File;
  previewUrl: string | null;
}

export interface FileUploadProps {
  id?: string;
  label?: string;
  accept?: string[];
  maxSizeBytes?: number;
  value: SelectedUploadFile | null;
  onChange: (nextFile: SelectedUploadFile | null) => void;
  progress?: number | null;
  disabled?: boolean;
  helperText?: string;
  className?: string;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  id,
  label = "Attach Document",
  accept = ["application/pdf", "image/png", "image/jpeg"],
  maxSizeBytes = 5 * 1024 * 1024,
  value,
  onChange,
  progress = null,
  disabled = false,
  helperText,
  className,
}) => {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  const previewRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    previewRef.current = value?.previewUrl ?? null;
  }, [value]);

  React.useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  const handleCandidateFile = (candidate: File | undefined) => {
    if (!candidate || disabled) {
      return;
    }

    if (accept.length > 0 && !accept.includes(candidate.type)) {
      setValidationError(
        `Unsupported file format (${candidate.type || "unknown"}). Allowed: ${accept.join(", ")}.`,
      );
      return;
    }

    if (candidate.size > maxSizeBytes) {
      setValidationError(
        `File exceeds maximum allowed size of ${formatFileSize(maxSizeBytes)}.`,
      );
      return;
    }

    setValidationError(null);
    if (value?.previewUrl) {
      URL.revokeObjectURL(value.previewUrl);
    }

    const previewUrl = candidate.type.startsWith("image/")
      ? URL.createObjectURL(candidate)
      : null;

    onChange({ file: candidate, previewUrl });
  };

  const handleRemove = () => {
    if (value?.previewUrl) {
      URL.revokeObjectURL(value.previewUrl);
    }
    setValidationError(null);
    onChange(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div className={cn("space-y-2.5", className)}>
      {label ? (
        <label htmlFor={id} className="block text-sm font-medium text-foreground">
          {label}
        </label>
      ) : null}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) {
            setIsDragging(true);
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          handleCandidateFile(event.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/60 px-4 py-6 text-center transition-colors",
          isDragging && "border-primary bg-secondary",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept.join(",")}
          disabled={disabled}
          className="sr-only"
          onChange={(event) => handleCandidateFile(event.target.files?.[0])}
        />

        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary">
          <Upload className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-foreground">
          Drop a file here or{" "}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline"
          >
            browse local device
          </button>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {helperText ?? `Max size ${formatFileSize(maxSizeBytes)} · Client selection only`}
        </p>
      </div>

      {validationError ? <ErrorMessage message={validationError} /> : null}

      {value ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {value.previewUrl ? (
                <img
                  src={value.previewUrl}
                  alt={value.file.name}
                  className="h-10 w-10 shrink-0 rounded-md border border-border object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-primary">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {value.file.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatFileSize(value.file.size)}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleRemove}
              disabled={disabled}
              aria-label="Remove selected file"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {typeof progress === "number" ? (
            <ProgressIndicator value={progress} label="Upload preview progress" />
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
