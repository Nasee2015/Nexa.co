import * as React from "react";
import {
  CalendarCheck,
  Clock,
  FileUp,
  HelpCircle,
  ShieldCheck,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components";
import { WAYTONE_NAV_ITEMS } from "@/routes/navigation";

interface QuickActionDefinition {
  label: string;
  targetPath: string;
  icon: LucideIcon;
}

const QUICK_ACTIONS: QuickActionDefinition[] = [
  { label: "Lead Management", targetPath: "/crm/leads", icon: UserPlus },
  { label: "Bulk Lead Import", targetPath: "/crm/import", icon: FileUp },
  { label: "Follow-up Calls", targetPath: "/crm/follow-ups", icon: Clock },
  { label: "Demo Tracking", targetPath: "/crm/demo-bookings", icon: CalendarCheck },
  { label: "FAQ Management", targetPath: "/crm/faqs", icon: HelpCircle },
  { label: "User & Role Management", targetPath: "/admin/users", icon: ShieldCheck },
];

const ACTIVE_ROUTE_SET = new Set(
  WAYTONE_NAV_ITEMS.flatMap((item) => [
    item.path,
    ...(item.children?.map((child) => child.path) ?? []),
  ]),
);

export const QuickActionsBar: React.FC = () => {
  const availableActions = React.useMemo(
    () => QUICK_ACTIONS.filter((action) => ACTIVE_ROUTE_SET.has(action.targetPath)),
    [],
  );

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">CRM Quick Actions</CardTitle>
        <CardDescription>
          Direct shortcuts to active Waytone CRM workflows and staff controls.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {availableActions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.label}
                asChild
                variant="outline"
                className="h-auto justify-start gap-2.5 bg-background px-3 py-2.5 text-left text-xs font-medium hover:border-primary/40 hover:bg-secondary"
              >
                <Link to={action.targetPath}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-secondary text-primary">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{action.label}</span>
                </Link>
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};
