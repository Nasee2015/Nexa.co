import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface DetailFieldItem {
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}

export interface ViewDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: DetailFieldItem[];
  footerActions?: React.ReactNode;
  closeLabel?: string;
}

export const ViewDetailsModal: React.FC<ViewDetailsModalProps> = ({
  open,
  onOpenChange,
  title,
  description,
  fields,
  footerActions,
  closeLabel = "Close",
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        <dl className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/60 p-4 sm:grid-cols-2">
          {fields.map((field) => (
            <div
              key={field.label}
              className={field.fullWidth ? "space-y-1 sm:col-span-2" : "space-y-1"}
            >
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {field.label}
              </dt>
              <dd className="text-sm font-medium text-foreground">{field.value}</dd>
            </div>
          ))}
        </dl>

        <DialogFooter>
          {footerActions}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {closeLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
