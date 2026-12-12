import * as React from "react"
import { FileText, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormField } from "./form-field"
import { cn } from "@/lib/utils"

export interface UploadedFilePreview {
  name: string
  size: number
  type: string
}

export interface FileUploadProps {
  label?: string
  helperText?: string
  error?: string
  required?: boolean
  accept?: string
  multiple?: boolean
  maxSizeMb?: number
  files?: UploadedFilePreview[]
  onFilesChange?: (files: UploadedFilePreview[]) => void
  disabled?: boolean
  className?: string
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const FileUpload: React.FC<FileUploadProps> = ({
  label,
  helperText,
  error,
  required,
  accept,
  multiple = false,
  maxSizeMb = 10,
  files,
  onFilesChange,
  disabled = false,
  className,
}) => {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [internalFiles, setInternalFiles] = React.useState<UploadedFilePreview[]>([])
  const [isDragging, setIsDragging] = React.useState(false)
  const [localError, setLocalError] = React.useState<string | undefined>()

  const isControlled = files !== undefined
  const currentFiles = isControlled ? files : internalFiles

  const updateFiles = (next: UploadedFilePreview[]) => {
    if (!isControlled) {
      setInternalFiles(next)
    }
    onFilesChange?.(next)
  }

  const handleSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    setLocalError(undefined)

    const maxBytes = maxSizeMb * 1024 * 1024
    const incoming: UploadedFilePreview[] = []
    for (const f of Array.from(fileList)) {
      if (f.size > maxBytes) {
        setLocalError(`"${f.name}" exceeds the ${maxSizeMb} MB limit.`)
        continue
      }
      incoming.push({ name: f.name, size: f.size, type: f.type })
    }

    if (incoming.length === 0) return
    updateFiles(multiple ? [...currentFiles, ...incoming] : [incoming[0]])
  }

  const removeFile = (index: number) => {
    updateFiles(currentFiles.filter((_, idx) => idx !== index))
  }

  const displayError = error ?? localError

  return (
    <FormField
      label={label}
      required={required}
      error={displayError}
      helperText={helperText}
      className={className}
    >
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          if (!disabled) handleSelected(e.dataTransfer.files)
        }}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-dashed border-input bg-muted/20 px-4 py-5 text-center transition-colors",
          !disabled && "cursor-pointer hover:border-primary/60 hover:bg-muted/40",
          isDragging && "border-primary bg-primary/5",
          displayError && "border-destructive",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            handleSelected(e.target.files)
            e.target.value = ""
          }}
        />
        <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Upload className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium text-foreground">
          Click to upload <span className="text-muted-foreground font-normal">or drag and drop</span>
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {accept ? `Accepted: ${accept}` : "PDF, DOCX, PNG, JPG"} • Max {maxSizeMb} MB
        </p>
      </div>

      {currentFiles.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {currentFiles.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-1.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate font-medium text-foreground">
                  {file.name}
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  ({formatFileSize(file.size)})
                </span>
              </div>
              {!disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-destructive"
                  onClick={() => removeFile(idx)}
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </FormField>
  )
}
