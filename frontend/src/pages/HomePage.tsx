import * as React from "react";
import { LayoutGrid, Palette, ShieldCheck, SunMoon } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  Switch,
} from "@/components";
import { useTheme } from "@/hooks";
import { WAYTONE_NAV_ITEMS } from "@/routes/navigation";
import { getSupabaseConfigurationSummary, WAYTONE_ORGANIZATION } from "@/services";

const WAYTONE_COLOR_TOKENS = [
  { label: "Canvas Background", hex: "#FFFAEE", swatchClass: "bg-[#FFFAEE] border-border" },
  { label: "Primary Green", hex: "#A1C894", swatchClass: "bg-[#A1C894] border-transparent" },
  { label: "Dark Grey Ink", hex: "#3D3D3D", swatchClass: "bg-[#3D3D3D] border-transparent" },
  { label: "Surface White", hex: "#FFFFFF", swatchClass: "bg-[#FFFFFF] border-border" },
];

export const HomePage: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const supabaseStatus = getSupabaseConfigurationSummary();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${WAYTONE_ORGANIZATION.name} ERP`}
        description="Step 15.2 — Reusable Frontend Foundation, Brand Design System & Navigation Shell"
        actions={
          <Button asChild size="sm">
            <Link to="/design-system">
              <Palette className="h-4 w-4" aria-hidden="true" />
              Inspect UI Component Library
            </Link>
          </Button>
        }
      />

      {/* Architecture & Design Readiness Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Waytone Brand Tokens</CardTitle>
              <Badge variant="outline">Active Theme</Badge>
            </div>
            <CardDescription>
              Consistent high-contrast surface and brand palette applied globally.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5">
            {WAYTONE_COLOR_TOKENS.map((token) => (
              <div
                key={token.hex}
                className="flex items-center gap-2 rounded-md border border-border/80 bg-background/70 p-2"
              >
                <span className={`h-5 w-5 shrink-0 rounded-sm border ${token.swatchClass}`} />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-medium text-foreground">
                    {token.label}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground">{token.hex}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Appearance & Responsiveness</CardTitle>
              <SunMoon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <CardDescription>
              Light theme by default with locally persisted dark theme preference.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border/80 bg-background/70 px-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-foreground">Dark Theme</div>
                <div className="text-xs text-muted-foreground">
                  Active mode: {theme === "dark" ? "Dark" : "Light"}
                </div>
              </div>
              <Switch
                checked={theme === "dark"}
                onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
                aria-label="Toggle dark theme"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <LayoutGrid className="h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
              <span>{WAYTONE_NAV_ITEMS.length} sidebar navigation routes prepared</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Backend & Scope Guardrails</CardTitle>
              <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <CardDescription>
              Frontend design foundation isolated from database schemas and business modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-muted-foreground">
            <div className="rounded-md border border-border/80 bg-background/70 p-2.5">
              <span className="font-medium text-foreground">Supabase Configuration: </span>
              {supabaseStatus.isConfigured ? "Environment variables loaded." : supabaseStatus.message}
            </div>
            <p>
              Zero demo records or mock operational statistics are rendered on this dashboard.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Empty Operational Workspace Notice */}
      <Card>
        <CardHeader>
          <CardTitle>Operational Dashboard Workspace</CardTitle>
          <CardDescription>
            Reserved canvas for Waytone Skill Development Centre modules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No business modules connected yet"
            description="Admissions, student enrollments, courses, attendance, and financial summaries remain unpopulated in Step 15.2 until database tables and authentication are implemented in later steps."
            action={
              <Button asChild variant="outline" size="sm">
                <Link to="/design-system">Review Step 15.2 UI Components</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
};
