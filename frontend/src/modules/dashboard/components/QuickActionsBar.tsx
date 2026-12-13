import * as React from "react";
import {
  CheckSquare,
  CreditCard,
  GraduationCap,
  Layers,
  UserPlus,
  Users,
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
  { label: "Add New Enquiry", targetPath: "/crm/leads", icon: UserPlus },
  { label: "Register Student", targetPath: "/students", icon: GraduationCap },
  { label: "Create Batch", targetPath: "/batches", icon: Layers },
  { label: "Add Employee", targetPath: "/employees", icon: Users },
  { label: "Record Fee Payment", targetPath: "/fees", icon: CreditCard },
  { label: "Create Task", targetPath: "/tasks", icon: CheckSquare },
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
        <CardTitle className="text-base">Quick Actions</CardTitle>
        <CardDescription>
          Direct shortcuts to prepared Waytone operational workspaces.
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
