import * as React from "react"
import { ArrowRight, Building2, Globe, Mail, MapPin, Phone } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { RealCompanyRecord } from "@/types/super-admin"

export interface ViewCompanyDialogProps {
  company: RealCompanyRecord | null
  onOpenChange: (open: boolean) => void
  onOpenDashboard: (company: RealCompanyRecord) => void
}

export const ViewCompanyDialog: React.FC<ViewCompanyDialogProps> = ({
  company,
  onOpenChange,
  onOpenDashboard,
}) => {
  if (!company) return null

  return (
    <Dialog open={Boolean(company)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4 text-primary" />
            {company.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Company Code: {company.company_code ?? company.slug.toUpperCase()} •{" "}
            {company.business_type || "Unspecified"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={company.status === "active" ? "success" : "secondary"}>
              {company.status === "active" ? "Active" : "Inactive"}
            </Badge>
            <Badge variant="outline">Slug: {company.slug}</Badge>
            {company.logo_url && (
              <a
                href={company.logo_url}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                View Logo
              </a>
            )}
          </div>

          <div className="grid gap-3 rounded-lg border bg-muted/20 p-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <Mail className="h-3.5 w-3.5" /> Email
              </div>
              <div className="font-medium text-foreground">
                {company.email || "—"}
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <Phone className="h-3.5 w-3.5" /> Phone
              </div>
              <div className="font-medium text-foreground">
                {company.phone || "—"}
              </div>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" /> Address
              </div>
              <div className="text-foreground">{company.address || "—"}</div>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                <Globe className="h-3.5 w-3.5" /> Website
              </div>
              {company.website ? (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  {company.website}
                </a>
              ) : (
                <span className="text-muted-foreground">Not provided</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
            <span>Created: {company.created_at.slice(0, 10)}</span>
            <span>Updated: {company.updated_at.slice(0, 10)}</span>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false)
              onOpenDashboard(company)
            }}
            className="gap-1.5"
          >
            Open Company Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
