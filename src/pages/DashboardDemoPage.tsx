import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building,
  CheckCircle2,
  DollarSign,
  Download,
  Filter,
  Info,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import type { LayoutContextType } from "@/components/layout/AppLayout"

export const DashboardDemoPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { success, error, warning, info } = useToast()

  // Component demo state
  const [inputText, setInputText] = React.useState("")
  const [hasInputError, setHasInputError] = React.useState(false)
  const [isSimulatedLoading, setIsSimulatedLoading] = React.useState(false)
  const [dialogInput, setDialogInput] = React.useState("")
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)

  const handleSimulateAction = () => {
    setIsSimulatedLoading(true)
    setTimeout(() => {
      setIsSimulatedLoading(false)
      success("Operation completed successfully", "Simulated action executed cleanly.")
    }, 1200)
  }

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialogInput.trim()) {
      error("Entity Name Required", "Please enter an entity name to proceed.")
      return
    }
    setIsDialogOpen(false)
    success("Entity Tag Created", `Registered tag "${dialogInput}" under ${activeCompany.name}.`)
    setDialogInput("")
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Page Title & Multi-Company Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              UI System Foundation
            </h1>
            <Badge variant="success">Phase 1 Ready</Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Standardized design system, accessible components, and responsive layout for{" "}
            <span className="font-semibold text-foreground">{activeCompany.name}</span>.
          </p>
        </div>

        {/* Header Action Buttons using Dialog */}
        <div className="flex items-center gap-2.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <Filter className="h-4 w-4" />
                <span>Filters</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>View Options</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => info("Active Entities View Selected")}>
                Active Companies Only
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => info("Consolidated Ledger Selected")}>
                Group Consolidated
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => info("Audit Scope Selected")}>
                Compliance Scope
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" />
                <span>Add Entity Tag</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Entity Tag</DialogTitle>
                <DialogDescription>
                  Create an organizational tag scoped to{" "}
                  <strong className="text-foreground">{activeCompany.name}</strong>.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleDialogSubmit} className="space-y-4 py-2">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-foreground">
                    Tag Identifier
                  </label>
                  <Input
                    placeholder="e.g., EMEA-SALES-2026"
                    value={dialogInput}
                    onChange={(e) => setDialogInput(e.target.value)}
                    autoFocus
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tags assist in multi-company transaction scoping and filtering.
                  </p>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button type="submit">Confirm & Register</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 1. Responsive KPI Metric Cards Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Responsive KPI Cards (Card & Badge)
          </h2>
          <span className="text-xs text-muted-foreground">1-col (mobile) &rarr; 2-col (tablet) &rarr; 4-col (desktop)</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Consolidated Scope
              </CardTitle>
              <Building className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeCompany.code}</div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="success" className="gap-1">
                  <ArrowUpRight className="h-3 w-3" />
                  Online
                </Badge>
                <span className="text-xs text-muted-foreground">Tenant scoped</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Active Currency
              </CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeCompany.currency}</div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="info">Multi-Currency</Badge>
                <span className="text-xs text-muted-foreground">FX Engine ready</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Assigned Authority
              </CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{activeCompany.role}</div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="secondary">RBAC Enforced</Badge>
                <span className="text-xs text-muted-foreground">Strict permissions</span>
              </div>
            </CardContent>
          </Card>

          <Card className="hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                System Health
              </CardTitle>
              <Sparkles className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">100% Operational</div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="outline" className="border-emerald-500 text-emerald-600">
                  Zero Errors
                </Badge>
                <span className="text-xs text-muted-foreground">Frontend verified</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 2. Interactive Component Showcase */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Buttons Showcase */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Reusable Button Component
            </CardTitle>
            <CardDescription>
              CVA variant driven with size presets, loading states, and icon composition.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Button Variants
              </span>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => success("Default Primary Clicked")}>
                  Primary
                </Button>
                <Button variant="secondary" onClick={() => info("Secondary Clicked")}>
                  Secondary
                </Button>
                <Button variant="outline" onClick={() => info("Outline Clicked")}>
                  Outline
                </Button>
                <Button variant="ghost" onClick={() => info("Ghost Clicked")}>
                  Ghost
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => warning("Destructive Clicked", "Action requires confirmation")}
                >
                  Destructive
                </Button>
                <Button variant="subtle" onClick={() => info("Subtle Variant Clicked")}>
                  Subtle
                </Button>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-border">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sizes & States
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm">Small (sm)</Button>
                <Button size="default">Default</Button>
                <Button size="lg">Large (lg)</Button>
                <Button size="icon" variant="outline" aria-label="Download">
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  disabled={isSimulatedLoading}
                  onClick={handleSimulateAction}
                  className="gap-2"
                >
                  {isSimulatedLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Simulate Async
                    </>
                  )}
                </Button>
                <Button disabled>Disabled</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Inputs & Form Elements Showcase */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Reusable Input Component
            </CardTitle>
            <CardDescription>
              Standardized inputs with states for validation errors, helper text, and disabled mode.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Standard Text Input
              </label>
              <Input
                placeholder="e.g., Enterprise Ledger Description..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Current value: {inputText || "(none)"}
              </p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground">
                  Validated Input with Error State
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setHasInputError((prev) => !prev)}
                >
                  Toggle Error: {hasInputError ? "ON" : "OFF"}
                </Button>
              </div>
              <Input
                error={hasInputError}
                placeholder="Enter valid corporate Tax ID..."
                defaultValue="INVALID-TAX-CODE-999"
              />
              {hasInputError ? (
                <p className="text-[11px] text-destructive flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3" />
                  Invalid Tax ID format for {activeCompany.name}.
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Format verified against jurisdiction rules.
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-border">
              <label className="text-xs font-medium text-foreground">
                Disabled Read-Only Field
              </label>
              <Input
                disabled
                value={`Internal Tenant UUID: ${activeCompany.id}`}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. Badges, Dialogs, Dropdowns & Toast Triggers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Badges & Status Indicators */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Badge Component & Status System
            </CardTitle>
            <CardDescription>
              Enterprise-grade status markers for entities, invoices, and workflows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Badge variant="default">Primary Badge</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="success">Active / Approved</Badge>
              <Badge variant="warning">Pending Review</Badge>
              <Badge variant="destructive">Suspended / Overdue</Badge>
              <Badge variant="info">Information</Badge>
            </div>

            <div className="rounded-lg bg-muted/40 p-4 border border-border/60 space-y-2">
              <span className="text-xs font-semibold text-foreground">
                Example Entity Status Row
              </span>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="font-medium">{activeCompany.name}</span>
                <Badge variant="success">Operational</Badge>
              </div>
              <div className="flex items-center justify-between text-xs py-1 border-t border-border/40">
                <span className="font-medium">Cross-Company Settlement</span>
                <Badge variant="warning">In Rebalance</Badge>
              </div>
              <div className="flex items-center justify-between text-xs py-1 border-t border-border/40">
                <span className="font-medium">Consolidated Tax Filing</span>
                <Badge variant="info">Scheduled</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Consistent Toast & Notification System */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Consistent Notification System (Toast)
            </CardTitle>
            <CardDescription>
              Built-in notification center using Sonner with rich styling and accessibility.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Trigger different notification types to verify design consistency across alerts:
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Button
                variant="outline"
                className="border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-xs gap-1.5"
                onClick={() =>
                  success(
                    "Success Notification",
                    "Record saved across all subsidiaries successfully."
                  )
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Success
              </Button>

              <Button
                variant="outline"
                className="border-destructive/40 text-destructive hover:bg-destructive/10 text-xs gap-1.5"
                onClick={() =>
                  error(
                    "Validation Error",
                    "A required field was omitted during verification."
                  )
                }
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Error
              </Button>

              <Button
                variant="outline"
                className="border-amber-600/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-xs gap-1.5"
                onClick={() =>
                  warning(
                    "Security Warning",
                    "Cross-border transfer limits reached for today."
                  )
                }
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Warning
              </Button>

              <Button
                variant="outline"
                className="border-sky-600/40 text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 text-xs gap-1.5"
                onClick={() =>
                  info(
                    "Information Notice",
                    "Maintenance scheduled for weekend settlement window."
                  )
                }
              >
                <Info className="h-3.5 w-3.5" />
                Info
              </Button>
            </div>

            <div className="rounded-lg border border-border p-3 text-xs text-muted-foreground flex items-center justify-between">
              <span>Try switching companies in the top navigation bar</span>
              <Badge variant="outline">Interactive</Badge>
            </div>
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground border-t border-border pt-4">
            Supports titles, descriptions, action buttons, progress bars, and dismiss gestures.
          </CardFooter>
        </Card>
      </div>

      {/* 4. Multi-Company & Modular Readiness Overview */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2 text-primary">
            <Building className="h-5 w-5" />
            Phase 1 Completion & Next Phase Readiness
          </CardTitle>
          <CardDescription>
            The reusable frontend UI foundation is established. No business database tables or CRM/HR/Finance business modules have been connected, maintaining clean boundaries.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-background rounded-md border border-border">
              <span className="font-semibold block mb-1">Tailwind CSS & shadcn/ui</span>
              <p className="text-muted-foreground">Configured with HSL CSS design tokens, dark mode readiness, and accessible Radix primitives.</p>
            </div>
            <div className="p-3 bg-background rounded-md border border-border">
              <span className="font-semibold block mb-1">React Router v7</span>
              <p className="text-muted-foreground">AppLayout wrapper with dynamic title, responsive sidebar, and clean route outlet integration.</p>
            </div>
            <div className="p-3 bg-background rounded-md border border-border">
              <span className="font-semibold block mb-1">TypeScript Strict Mode</span>
              <p className="text-muted-foreground">Zero type errors, strict null checks, and path alias (@/*) configured across the workspace.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
