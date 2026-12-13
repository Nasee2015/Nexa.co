import * as React from "react";
import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, EmptyState, PageHeader } from "@/components";
import type { NavItemConfig } from "@/routes/navigation";

export interface ModulePlaceholderPageProps {
  moduleConfig: NavItemConfig;
}

export const ModulePlaceholderPage: React.FC<ModulePlaceholderPageProps> = ({
  moduleConfig,
}) => {
  const Icon = moduleConfig.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        title={moduleConfig.label}
        description={moduleConfig.description}
        breadcrumbs={[{ label: "Waytone ERP", href: "/" }, { label: moduleConfig.label }]}
        actions={<Badge variant="outline">Navigation Placeholder</Badge>}
      />

      <Card>
        <CardContent className="pt-6">
          <EmptyState
            icon={<Icon className="h-5 w-5" aria-hidden="true" />}
            title={`${moduleConfig.label} module is scheduled for a future phase`}
            description="This route validates navigation, active menu highlighting, and responsive page framing without adding fake records or incomplete workflows."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Dashboard
                  </Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/design-system">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    Open UI Design System
                  </Link>
                </Button>
              </div>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
};
